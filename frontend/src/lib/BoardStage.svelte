<script lang="ts">
  import { Application, Assets, Container, Sprite, Texture } from 'pixi.js';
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
  type SheetSymbolId = Exclude<SymbolId, 'scatter'>;
  type SymbolVisualTuning = { scaleX?: number; scaleY?: number };

  const BOARD_SIZE = 7;
  const UPLOADED_SYMBOL_SHEET = '/assets/symbols/uploaded-symbols-12.webp?v=584068bd';
  const UPLOADED_SCATTER_SYMBOL = '/assets/symbols/scatter-symbol.png?v=20260817-235346';
  const UPLOADED_BOARD_IMAGE = '/assets/board/chaos-board.png?v=20260817-7x7-transparent';
  const SYMBOL_TARGET_SCALE = 1.2;
  const SYMBOL_VISUAL_TUNING: Partial<Record<SymbolId, SymbolVisualTuning>> = {
    chaos: { scaleX: 1.38, scaleY: 0.92 }
  };
  const BOARD_CELL_X = [309, 419, 527.5, 635.5, 744.5, 854, 963.5].map((value) => value / 1254);
  const BOARD_CELL_Y = [294.5, 401.5, 508.5, 615, 721.5, 828.5, 933.5].map((value) => value / 1254);
  const SYMBOL_FRAMES: Record<SheetSymbolId, { col: number; row: number }> = {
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
  let uploadedSymbolTextures = new Map<SheetSymbolId, Texture>();
  let uploadedScatterTexture: Texture | null = null;
  let uploadedBoardTexture: Texture | null = null;
  let playbackGeneration = 0;
  let playing = false;
  let disposed = false;
  let symbolIdleFrame: number | null = null;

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

  function stopSymbolIdle(): void {
    if (symbolIdleFrame === null) return;
    cancelAnimationFrame(symbolIdleFrame);
    symbolIdleFrame = null;
  }

  function resetSymbolIdlePose(): void {
    for (const node of symbolNodes.values()) {
      node.scale.set(1);
      node.rotation = 0;
      node.alpha = 1;
    }
  }

  function startSymbolIdle(): void {
    if (!app || disposed || playing || symbolIdleFrame !== null || symbolNodes.size === 0) return;
    symbolIdleFrame = requestAnimationFrame((now) => {
      symbolIdleFrame = null;
      if (!app || disposed || playing) return;

      let index = 0;
      for (const node of symbolNodes.values()) {
        const row = Math.floor(index / BOARD_SIZE);
        const col = index % BOARD_SIZE;
        node.alpha = 0.95 + Math.sin(now * 0.0022 + row * 0.42 + col * 0.3) * 0.05;
        index += 1;
      }

      app.render();
      startSymbolIdle();
    });
  }

  function clearStage() {
    if (!app) return;
    stopSymbolIdle();
    resetStage();
    for (const child of app.stage.removeChildren()) {
      child.destroy({ children: true, texture: false, textureSource: false });
    }
    symbolNodes = new Map();
  }

  function destroySymbolTextures(): void {
    for (const texture of uploadedSymbolTextures.values()) texture.destroy(true);
    uploadedSymbolTextures.clear();
  }

  function getSymbolTexture(symbol: SymbolId): Texture {
    if (symbol === 'scatter') {
      if (!uploadedScatterTexture) throw new Error('Uploaded scatter artwork is not loaded');
      return uploadedScatterTexture;
    }

    const texture = uploadedSymbolTextures.get(symbol);
    if (!texture) throw new Error(`Uploaded symbol artwork is not loaded for ${symbol}`);
    return texture;
  }

  async function loadUploadedSymbolTextures(): Promise<void> {
    const image = new Image();
    image.decoding = 'async';
    image.src = UPLOADED_SYMBOL_SHEET;
    await image.decode();

    destroySymbolTextures();
    for (const [symbol, frame] of Object.entries(SYMBOL_FRAMES) as Array<[SheetSymbolId, { col: number; row: number }]>) {
      const canvas = document.createElement('canvas');
      canvas.width = 96;
      canvas.height = 96;
      const context = canvas.getContext('2d');
      if (!context) throw new Error('Unable to prepare uploaded symbol artwork');

      context.imageSmoothingEnabled = false;
      context.drawImage(image, frame.col * 96, frame.row * 96, 96, 96, 0, 0, 96, 96);
      const texture = Texture.from(canvas);
      texture.source.scaleMode = 'linear';
      uploadedSymbolTextures.set(symbol, texture);
    }
  }

  async function loadUploadedBoardTexture(): Promise<void> {
    uploadedBoardTexture = await loadTransparentBoardTexture();
  }

  async function loadTransparentBoardTexture(): Promise<Texture> {
    const image = new Image();
    image.decoding = 'async';
    image.src = UPLOADED_BOARD_IMAGE;
    await image.decode();

    const canvas = document.createElement('canvas');
    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Unable to prepare uploaded board artwork');

    context.drawImage(image, 0, 0);
    const frame = context.getImageData(0, 0, canvas.width, canvas.height);
    makeConnectedWhiteBackgroundTransparent(frame.data, canvas.width, canvas.height);
    context.putImageData(frame, 0, 0);
    return Texture.from(canvas);
  }

  function makeConnectedWhiteBackgroundTransparent(pixels: Uint8ClampedArray, width: number, height: number): void {
    const seen = new Uint8Array(width * height);
    const stack = [0, width - 1, (height - 1) * width, height * width - 1];
    const isWhiteBackground = (pixelIndex: number) => {
      const offset = pixelIndex * 4;
      return pixels[offset + 3] > 0 && pixels[offset] > 245 && pixels[offset + 1] > 245 && pixels[offset + 2] > 245;
    };

    while (stack.length > 0) {
      const pixelIndex = stack.pop()!;
      if (pixelIndex < 0 || pixelIndex >= seen.length || seen[pixelIndex] || !isWhiteBackground(pixelIndex)) continue;
      seen[pixelIndex] = 1;
      pixels[pixelIndex * 4 + 3] = 0;

      const x = pixelIndex % width;
      if (x > 0) stack.push(pixelIndex - 1);
      if (x < width - 1) stack.push(pixelIndex + 1);
      if (pixelIndex >= width) stack.push(pixelIndex - width);
      if (pixelIndex < width * (height - 1)) stack.push(pixelIndex + width);
    }
  }

  function createSymbolNode(symbol: SymbolId, row: number, col: number, metrics = layout()): Container {
    const center = cellCenter(row, col, metrics);
    const node = new Container();
    const sprite = new Sprite(getSymbolTexture(symbol));
    const nativeWidth = Math.max(sprite.texture.frame.width, 1);
    const nativeHeight = Math.max(sprite.texture.frame.height, 1);
    const targetSize = metrics.cell * SYMBOL_TARGET_SCALE;
    const tuning = SYMBOL_VISUAL_TUNING[symbol] ?? {};
    const baseScale = Math.min(targetSize / nativeWidth, targetSize / nativeHeight);
    sprite.anchor.set(0.5);
    sprite.roundPixels = true;
    sprite.scale.set(baseScale * (tuning.scaleX ?? 1), baseScale * (tuning.scaleY ?? 1));
    node.x = Math.round(center.x);
    node.y = Math.round(center.y);
    node.addChild(sprite);
    return node;
  }

  function renderBoard(board: Board) {
    if (!app || !uploadedBoardTexture || uploadedSymbolTextures.size === 0 || !uploadedScatterTexture) return;
    assertBoard(board);
    currentBoard = cloneBoard(board);
    stopSymbolIdle();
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
    if (!playing) startSymbolIdle();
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
    stopSymbolIdle();
    resetSymbolIdlePose();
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
        resolution: Math.min(window.devicePixelRatio || 1, 2),
        roundPixels: true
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

      await loadUploadedSymbolTextures();
      uploadedScatterTexture = (await Assets.load(UPLOADED_SCATTER_SYMBOL)) as Texture;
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
      stopSymbolIdle();
      resizeObserver?.disconnect();
      resizeObserver = null;
      clearStage();
      destroySymbolTextures();
      uploadedScatterTexture = null;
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
