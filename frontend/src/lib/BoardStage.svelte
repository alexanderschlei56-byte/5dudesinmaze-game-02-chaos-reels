<script lang="ts">
  import { Application, Assets, Container, Rectangle, Sprite, Texture } from 'pixi.js';
  import { onMount } from 'svelte';
  import { AnimationController } from './animation/AnimationController';
  import { planCascadeMotion } from './animation/boardMotion';
  import { getChainVfxProfile } from './animation/chainVfx';
  import { easeOutBack, easeOutCubic, lerp } from './animation/easing';
  import type { AnimationStepContext } from './animation/types';
  import {
    assertBoard,
    cloneBoard,
    positionKey,
    type Board,
    type PlaybackCascade,
    type PlaybackOptions,
    type PlaybackSequence,
    type Position,
    type SymbolId
  } from './outcome';

  export let initialBoard: Board;

  type Layout = {
    cell: number;
    gap: number;
    gridSize: number;
    offsetX: number;
    offsetY: number;
    boardSize: number;
    boardX: number;
    boardY: number;
  };
  type MoveSpec = { node: Container; fromX: number; fromY: number; toX: number; toY: number };

  const BOARD_SIZE = 7;
  const UPLOADED_SYMBOL_SHEET = '/assets/symbols/uploaded-symbols-12.webp?v=584068bd';
  const UPLOADED_BOARD_PARTS = Array.from(
    { length: 8 },
    (_, index) => `/assets/board/parts/part${String(index).padStart(2, '0')}.b64?v=df2c5628`
  );
  const BOARD_CELL_X = [256, 384.5, 506.5, 626.5, 746, 867, 995.5].map((value) => value / 1254);
  const BOARD_CELL_Y = [252, 366.5, 480, 595.5, 713, 828.5, 941.5].map((value) => value / 1254);
  const SYMBOL_FRAMES: Record<SymbolId, { col: number; row: number }> = {
    chaos: { col: 0, row: 0 },
    bomb: { col: 1, row: 0 },
    wild: { col: 2, row: 0 },
    plasma: { col: 3, row: 0 },
    orb: { col: 4, row: 0 },
    crystal: { col: 5, row: 0 },
    core: { col: 0, row: 1 },
    diamond: { col: 1, row: 1 },
    crown: { col: 2, row: 1 },
    lightning: { col: 3, row: 1 },
    comet: { col: 4, row: 1 },
    multiplier: { col: 5, row: 1 }
  };

  let host: HTMLDivElement;
  let app: Application | null = null;
  let resizeObserver: ResizeObserver | null = null;
  let viewportWidth = 1;
  let viewportHeight = 1;
  let currentBoard: Board | null = null;
  let symbolNodes = new Map<string, Container>();
  let symbolTextureCache = new Map<SymbolId, Texture>();
  let uploadedSheetTexture: Texture | null = null;
  let uploadedBoardTexture: Texture | null = null;
  let playbackGeneration = 0;
  let playing = false;
  let disposed = false;

  function layout(): Layout {
    const boardSize = Math.max(1, Math.min(viewportWidth, viewportHeight));
    const boardX = (viewportWidth - boardSize) / 2;
    const boardY = (viewportHeight - boardSize) / 2;
    const cell = boardSize * 0.0825;
    const gap = 0;
    const gridSize = boardSize * 0.59;
    return {
      cell,
      gap,
      gridSize,
      offsetX: boardX + boardSize * BOARD_CELL_X[0] - cell / 2,
      offsetY: boardY + boardSize * BOARD_CELL_Y[0] - cell / 2,
      boardSize,
      boardX,
      boardY
    };
  }

  function cellCenter(row: number, col: number, metrics = layout()) {
    return {
      x: metrics.boardX + metrics.boardSize * BOARD_CELL_X[col],
      y: metrics.boardY + metrics.boardSize * BOARD_CELL_Y[row]
    };
  }

  function resetStage(): void {
    if (!app) return;
    app.stage.x = 0;
    app.stage.y = 0;
    app.stage.rotation = 0;
    app.stage.scale.set(1);
  }

  function clearStage() {
    if (!app) return;
    resetStage();
    for (const child of app.stage.removeChildren()) child.destroy({ children: true });
    symbolNodes = new Map();
  }

  function destroySymbolTextures(): void {
    for (const texture of symbolTextureCache.values()) texture.destroy();
    symbolTextureCache.clear();
  }

  function getSymbolTexture(symbol: SymbolId): Texture {
    const cached = symbolTextureCache.get(symbol);
    if (cached) return cached;
    if (!uploadedSheetTexture) throw new Error('Uploaded symbol artwork is not loaded');
    const frame = SYMBOL_FRAMES[symbol];
    const texture = new Texture({
      source: uploadedSheetTexture.source,
      frame: new Rectangle(frame.col * 96, frame.row * 96, 96, 96)
    });
    symbolTextureCache.set(symbol, texture);
    return texture;
  }

  async function loadUploadedBoardTexture(): Promise<void> {
    const parts = await Promise.all(
      UPLOADED_BOARD_PARTS.map(async (url) => {
        const response = await fetch(url);
        if (!response.ok) throw new Error(`Failed to load board artwork part (${response.status})`);
        return (await response.text()).trim();
      })
    );

    const bytes = decodeBoardArtworkParts(parts);
    const payload = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
    const objectUrl = URL.createObjectURL(new Blob([payload], { type: 'image/webp' }));
    try {
      uploadedBoardTexture = (await Assets.load(objectUrl)) as Texture;
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  }

  function decodeBase64Part(base64: string): Uint8Array {
    let normalized = base64.replace(/=+$/g, '');
    if (normalized.length % 4 === 1) normalized = normalized.slice(0, -1);
    normalized += '='.repeat((4 - (normalized.length % 4)) % 4);
    const binary = atob(normalized);
    const bytes = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index += 1) {
      bytes[index] = binary.charCodeAt(index);
    }
    return bytes;
  }

  function concatBytes(chunks: Uint8Array[]): Uint8Array {
    const totalLength = chunks.reduce((sum, chunk) => sum + chunk.length, 0);
    const bytes = new Uint8Array(totalLength);
    let offset = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, offset);
      offset += chunk.length;
    }
    return bytes;
  }

  function trimWebpPayload(bytes: Uint8Array): Uint8Array {
    const header = new TextDecoder('ascii').decode(bytes.slice(0, 12));
    if (!header.startsWith('RIFF') || !header.endsWith('WEBP') || bytes.length < 12) return bytes;

    const declaredLength = new DataView(bytes.buffer, bytes.byteOffset + 4, 4).getUint32(0, true) + 8;
    if (declaredLength > 12 && declaredLength <= bytes.length) return bytes.slice(0, declaredLength);
    return bytes;
  }

  function decodeBoardArtworkParts(parts: string[]): Uint8Array {
    const hasPartPadding = parts.slice(0, -1).some((part) => part.endsWith('='));
    if (!hasPartPadding) return decodeBase64Part(parts.join(''));
    return trimWebpPayload(concatBytes(parts.map(decodeBase64Part)));
  }

  function createSymbolNode(symbol: SymbolId, row: number, col: number, metrics = layout()): Container {
    const center = cellCenter(row, col, metrics);
    const node = new Container();
    const sprite = new Sprite(getSymbolTexture(symbol));
    const nativeSize = Math.max(sprite.texture.frame.width, sprite.texture.frame.height, 1);
    const targetSize = metrics.cell * 0.94;
    sprite.anchor.set(0.5);
    sprite.scale.set(targetSize / nativeSize);
    node.x = center.x;
    node.y = center.y;
    node.addChild(sprite);
    return node;
  }

  function renderBoard(board: Board) {
    if (!app || !uploadedBoardTexture || !uploadedSheetTexture) return;
    assertBoard(board);
    currentBoard = cloneBoard(board);
    clearStage();

    const metrics = layout();
    const boardSprite = new Sprite(uploadedBoardTexture);
    const symbols = new Container();
    boardSprite.x = metrics.boardX;
    boardSprite.y = metrics.boardY;
    boardSprite.width = metrics.boardSize;
    boardSprite.height = metrics.boardSize;

    for (let row = 0; row < BOARD_SIZE; row += 1) {
      for (let col = 0; col < BOARD_SIZE; col += 1) {
        const symbol = board[row]?.[col];
        if (!symbol) continue;
        const node = createSymbolNode(symbol, row, col, metrics);
        symbols.addChild(node);
        symbolNodes.set(positionKey({ row, col }), node);
      }
    }

    app.stage.addChild(boardSprite, symbols);
    app.render();
  }

  function tween(duration: number, generation: number, update: (progress: number) => void): Promise<void> {
    if (duration <= 0) {
      update(1);
      app?.render();
      return Promise.resolve();
    }
    return new Promise((resolve) => {
      const started = performance.now();
      const frame = (now: number) => {
        if (disposed || generation !== playbackGeneration) {
          resolve();
          return;
        }
        const progress = Math.min(1, (now - started) / duration);
        update(progress);
        app?.render();
        if (progress >= 1) resolve();
        else requestAnimationFrame(frame);
      };
      requestAnimationFrame(frame);
    });
  }

  async function animateInitialDrop(board: Board, generation: number, duration: number) {
    renderBoard(board);
    const metrics = layout();
    const moves: Array<MoveSpec & { row: number }> = [];
    for (let row = 0; row < BOARD_SIZE; row += 1) {
      for (let col = 0; col < BOARD_SIZE; col += 1) {
        const node = symbolNodes.get(positionKey({ row, col }));
        if (!node) continue;
        const target = cellCenter(row, col, metrics);
        const startY = metrics.boardY - metrics.cell * (BOARD_SIZE - row + 0.75);
        node.x = target.x;
        node.y = startY;
        moves.push({ node, row, fromX: target.x, fromY: startY, toX: target.x, toY: target.y });
      }
    }
    app?.render();
    await tween(duration, generation, (progress) => {
      for (const move of moves) {
        const delay = move.row * 0.035;
        const local = Math.max(0, Math.min(1, (progress - delay) / Math.max(0.01, 1 - delay)));
        move.node.y = lerp(move.fromY, move.toY, easeOutBack(local));
      }
    });
    if (generation === playbackGeneration) renderBoard(board);
  }

  async function animateMatch(cascade: PlaybackCascade, generation: number, duration: number) {
    renderBoard(cascade.boardBefore);
    const nodes = cascade.removedCells
      .map((position) => symbolNodes.get(positionKey(position)))
      .filter((node): node is Container => Boolean(node));
    await tween(duration, generation, (progress) => {
      const pulse = 1 + Math.sin(progress * Math.PI) * 0.16;
      for (const node of nodes) {
        node.scale.set(pulse);
        node.alpha = 1;
      }
    });
  }

  async function animateExplosion(cascade: PlaybackCascade, generation: number, duration: number) {
    const nodes = cascade.removedCells
      .map((position) => symbolNodes.get(positionKey(position)))
      .filter((node): node is Container => Boolean(node));
    await tween(duration, generation, (progress) => {
      const eased = easeOutCubic(progress);
      const flash = 1 + Math.sin(progress * Math.PI) * 0.22;
      for (const node of nodes) {
        node.alpha = 1 - eased;
        node.scale.set(Math.max(0.05, flash - eased * 0.78));
      }
    });
  }

  async function commitClear(cascade: PlaybackCascade, generation: number, duration: number) {
    if (generation !== playbackGeneration) return;
    renderBoard(cascade.boardAfterRemoval);
    await pause(duration, generation);
  }

  function moveSpecForPosition(from: Position, to: Position, sourceBoard: Board): MoveSpec {
    const key = positionKey(from);
    let node = symbolNodes.get(key);
    if (!node) {
      const symbol = sourceBoard[from.row]?.[from.col];
      if (!symbol) throw new Error(`Missing visual survivor at ${from.row}:${from.col}`);
      node = createSymbolNode(symbol, from.row, from.col);
      symbolNodes.set(key, node);
      app?.stage.addChild(node);
    }
    const target = cellCenter(to.row, to.col);
    return { node, fromX: node.x, fromY: node.y, toX: target.x, toY: target.y };
  }

  async function animateGravityPhase(cascade: PlaybackCascade, generation: number, duration: number) {
    renderBoard(cascade.boardAfterRemoval);
    const plan = planCascadeMotion(cascade.boardAfterRemoval, cascade.boardAfterRefill, cascade.gravity);
    const moves = plan.survivorMoves.map((move) => moveSpecForPosition(move.from, move.to, cascade.boardAfterRemoval));
    await tween(duration, generation, (progress) => {
      const eased = easeOutCubic(progress);
      for (const move of moves) {
        move.node.x = lerp(move.fromX, move.toX, eased);
        move.node.y = lerp(move.fromY, move.toY, eased);
      }
    });
    if (generation === playbackGeneration) renderBoard(plan.boardAfterGravity);
  }

  async function animateRefillPhase(cascade: PlaybackCascade, generation: number, duration: number) {
    const plan = planCascadeMotion(cascade.boardAfterRemoval, cascade.boardAfterRefill, cascade.gravity);
    renderBoard(plan.boardAfterGravity);
    const metrics = layout();
    const moves: Array<MoveSpec & { order: number }> = [];
    const orderedSpawns = [...plan.spawnPositions].sort((a, b) =>
      cascade.gravity === 'down' ? a.row - b.row || a.col - b.col : b.row - a.row || a.col - b.col
    );

    orderedSpawns.forEach((position, index) => {
      const symbol = cascade.boardAfterRefill[position.row]?.[position.col];
      if (!symbol) return;
      const node = createSymbolNode(symbol, position.row, position.col, metrics);
      const target = cellCenter(position.row, position.col, metrics);
      const startY = cascade.gravity === 'down'
        ? metrics.boardY - metrics.cell * (1.25 + index / BOARD_SIZE)
        : metrics.boardY + metrics.boardSize + metrics.cell * (0.25 + index / BOARD_SIZE);
      node.x = target.x;
      node.y = startY;
      app?.stage.addChild(node);
      moves.push({ node, order: index, fromX: target.x, fromY: startY, toX: target.x, toY: target.y });
    });

    app?.render();
    await tween(duration, generation, (progress) => {
      for (const move of moves) {
        const delay = Math.min(0.28, move.order * 0.012);
        const local = Math.max(0, Math.min(1, (progress - delay) / Math.max(0.01, 1 - delay)));
        move.node.y = lerp(move.fromY, move.toY, easeOutBack(local));
      }
    });
    if (generation === playbackGeneration) renderBoard(cascade.boardAfterRefill);
  }

  async function animateChainPhase(generation: number, duration: number, chain: number) {
    const profile = getChainVfxProfile(chain);
    const nodes = [...symbolNodes.values()];
    await tween(duration, generation, (progress) => {
      const wave = profile.chaosTransition
        ? Math.pow(Math.sin(progress * Math.PI * 2), 2)
        : Math.sin(progress * Math.PI);
      const pulse = 1 + (profile.pulseScale - 1) * wave;
      for (const node of nodes) {
        node.scale.set(pulse);
        node.alpha = Math.min(1, 0.9 + profile.glowAlpha * 0.1 * wave);
        node.rotation = profile.chaosTransition ? Math.sin(progress * Math.PI * 2) * 0.02 : 0;
      }
    });
    for (const node of nodes) {
      node.scale.set(1);
      node.alpha = 1;
      node.rotation = 0;
    }
    app?.render();
  }

  async function pause(duration: number, generation: number) {
    await tween(duration, generation, () => undefined);
  }

  function cascadeFrom(context: AnimationStepContext): PlaybackCascade {
    if (!context.cascade) throw new Error('Cascade animation phase requires cascade data');
    return context.cascade;
  }

  export function showBoard(board: Board): void {
    playbackGeneration += 1;
    playing = false;
    currentBoard = cloneBoard(board);
    renderBoard(board);
  }

  export async function playSequence(sequence: PlaybackSequence, options: PlaybackOptions = {}): Promise<void> {
    if (!app) throw new Error('Board renderer is not ready');
    const generation = ++playbackGeneration;
    playing = true;
    const controller = new AnimationController({
      drop: async (context) => animateInitialDrop(
        context.sequence.initialBoard,
        generation,
        context.timings.initialDrop * context.motionScale
      ),
      match: async (context) => animateMatch(
        cascadeFrom(context),
        generation,
        context.timings.matchGlow * context.motionScale
      ),
      explode: async (context) => animateExplosion(
        cascadeFrom(context),
        generation,
        context.timings.explosion * context.motionScale
      ),
      clear: async (context) => commitClear(
        cascadeFrom(context),
        generation,
        context.timings.clear * context.motionScale
      ),
      gravity: async (context) => animateGravityPhase(
        cascadeFrom(context),
        generation,
        context.timings.gravity * context.motionScale
      ),
      refill: async (context) => animateRefillPhase(
        cascadeFrom(context),
        generation,
        context.timings.refill * context.motionScale
      ),
      chain: async (context) => animateChainPhase(
        generation,
        context.timings.chainUpdate * context.motionScale,
        context.chain ?? 1
      ),
      pause: async (durationMs) => pause(durationMs, generation)
    });

    try {
      await controller.play(sequence, {
        motionScale: Math.max(0, options.motionScale ?? 1),
        hooks: options.hooks,
        isCancelled: () => disposed || generation !== playbackGeneration
      });
    } finally {
      if (generation === playbackGeneration) {
        playing = false;
        if (currentBoard) renderBoard(currentBoard);
      }
    }
  }

  onMount(() => {
    let cancelled = false;
    disposed = false;
    const boot = async () => {
      assertBoard(initialBoard, 'initialBoard');
      const instance = new Application();
      await instance.init({
        backgroundAlpha: 0,
        antialias: true,
        autoDensity: true,
        autoStart: false,
        resolution: Math.min(window.devicePixelRatio || 1, 2)
      });
      if (cancelled) {
        instance.destroy({ removeView: true }, { children: true });
        return;
      }

      app = instance;
      currentBoard = cloneBoard(initialBoard);
      host.appendChild(instance.canvas);
      instance.canvas.setAttribute('aria-label', 'CHAOS REELS 7 by 7 outcome playback board');
      instance.canvas.setAttribute('role', 'img');

      uploadedSheetTexture = (await Assets.load(UPLOADED_SYMBOL_SHEET)) as Texture;
      await loadUploadedBoardTexture();
      if (cancelled) return;

      const resize = () => {
        if (!app) return;
        const rect = host.getBoundingClientRect();
        viewportWidth = Math.max(1, Math.floor(rect.width));
        viewportHeight = Math.max(1, Math.floor(rect.height));
        app.renderer.resize(viewportWidth, viewportHeight);
        if (!playing && currentBoard) renderBoard(currentBoard);
      };

      resizeObserver = new ResizeObserver(resize);
      resizeObserver.observe(host);
      resize();
    };

    void boot();

    return () => {
      cancelled = true;
      disposed = true;
      playbackGeneration += 1;
      resizeObserver?.disconnect();
      resizeObserver = null;
      clearStage();
      destroySymbolTextures();
      uploadedSheetTexture = null;
      uploadedBoardTexture = null;
      app?.destroy({ removeView: true }, { children: true });
      app = null;
    };
  });
</script>

<div class="board-stage" bind:this={host}></div>

<style>
  .board-stage { width: 100%; height: 100%; min-height: 0; overflow: hidden; }
  .board-stage :global(canvas) { display: block; width: 100%; height: 100%; }
</style>
