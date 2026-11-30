<script lang="ts">
  import { Application, Assets, Container, Graphics, Sprite, Texture } from 'pixi.js';
  import { onMount } from 'svelte';
  import { AnimationController } from './animation/AnimationController';
  import { planCascadeMotion } from './animation/boardMotion';
  import { getChainVfxProfile } from './animation/chainVfx';
  import { easeOutBack, easeOutCubic, lerp } from './animation/easing';
  import { planExplosion, type ExplosionOrigin } from './animation/explosionVfx';
  import { REDUCED_MOTION_TIMINGS } from './animation/timings';
  import type { AnimationStepContext } from './animation/types';
  import { PUBLIC_ASSETS } from './publicAssets';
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
  let ready: Promise<void> | null = null;
  let app: Application | null = null;
  let resizeObserver: ResizeObserver | null = null;
  let motionPreference: MediaQueryList | null = null;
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
  let cancelTween: (() => void) | null = null;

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
    if (!app || disposed || playing || motionPreference?.matches || symbolIdleFrame !== null || symbolNodes.size === 0) return;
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
    image.src = PUBLIC_ASSETS.symbolSheet;
    await image.decode();
    if (disposed) return;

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

  async function loadTransparentBoardTexture(): Promise<Texture> {
    const image = new Image();
    image.decoding = 'async';
    image.src = PUBLIC_ASSETS.board;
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
    return new Promise((resolve, reject) => {
      const started = performance.now();
      let animationFrame: number;
      const finish = () => {
        if (cancelTween === cancel) cancelTween = null;
        resolve();
      };
      const cancel = () => {
        cancelAnimationFrame(animationFrame);
        finish();
      };
      const frame = (now: number) => {
        if (disposed || generation !== playbackGeneration) {
          finish();
          return;
        }

        try {
          const progress = Math.max(0, Math.min(1, (now - started) / duration));
          update(progress);
          app?.render();
          if (progress >= 1) finish();
          else animationFrame = requestAnimationFrame(frame);
        } catch (error) {
          if (cancelTween === cancel) cancelTween = null;
          reject(error);
        }
      };
      cancelTween = cancel;
      animationFrame = requestAnimationFrame(frame);
    });
  }

  async function animateInitialDrop(board: Board, generation: number, duration: number, reducedMotion: boolean) {
    renderBoard(board);
    if (reducedMotion) {
      await fadeSymbols([...symbolNodes.values()], duration, generation);
      return;
    }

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
        settleDrop(move.node, local);
      }
    });
    if (generation === playbackGeneration) renderBoard(board);
  }

  function settleDrop(node: Container, progress: number): void {
    const landing = Math.max(0, (progress - 0.75) / 0.25);
    const squash = Math.sin(landing * Math.PI) * 0.13;
    node.scale.set(1 + squash * 0.5, 1 - squash);
  }

  async function fadeSymbols(nodes: readonly Container[], duration: number, generation: number) {
    for (const node of nodes) node.alpha = 0.65;
    app?.render();
    await tween(duration, generation, (progress) => {
      for (const node of nodes) node.alpha = lerp(0.65, 1, easeOutCubic(progress));
    });
  }

  async function animateMatch(cascade: PlaybackCascade, generation: number, duration: number, reducedMotion: boolean) {
    renderBoard(cascade.boardBefore);
    const positions = cascade.wins ? cascade.wins.flatMap((win) => win.cells) : cascade.removedCells;
    const keys = Array.from(new Set(positions.map(positionKey)));
    const nodes = keys
      .map((key) => symbolNodes.get(key))
      .filter((node): node is Container => Boolean(node));
    const rings = new Graphics();
    const size = layout().cell * 0.90;
    app?.stage.addChild(rings);

    try {
      await tween(duration, generation, (progress) => {
        const pulse = Math.sin(progress * Math.PI);
        const charge = Math.max(0, (progress - 0.72) / 0.28);
        rings.clear();
        for (const node of nodes) {
          if (!reducedMotion) {
            node.scale.set(1 + pulse * 0.16 - charge * 0.21, 1 + pulse * 0.16 - charge * 0.29);
            if (charge > 0) {
              rings.moveTo(node.x - size * 0.22, node.y - size * 0.24)
                .lineTo(node.x + size * 0.02, node.y - size * 0.08)
                .lineTo(node.x - size * 0.07, node.y + size * 0.03)
                .lineTo(node.x + size * 0.20, node.y + size * 0.23)
                .stroke({ color: 0xfff7c9, alpha: charge, width: Math.max(1, size * 0.04) });
            }
          }
          rings.roundRect(node.x - size / 2, node.y - size / 2, size, size, size * 0.2)
            .stroke({ color: 0xd9ff9a, alpha: reducedMotion ? 0.74 : 0.52 + pulse * 0.40, width: Math.max(1, size * 0.045) });
        }
      });
    } finally {
      if (!rings.destroyed) rings.destroy();
    }
  }

  function drawExplosion(graphics: Graphics, origin: ExplosionOrigin, node: Container, cell: number, progress: number, reducedMotion: boolean): void {
    const { profile, fragments } = origin;
    const { x, y } = node;
    const stroke = Math.max(1, cell * 0.035);
    if (reducedMotion) {
      node.alpha = 1 - progress;
      graphics.circle(x, y, cell * 0.42).stroke({ color: profile.light, alpha: 0.75 * (1 - progress), width: stroke });
      return;
    }

    const travel = easeOutCubic(progress);
    const life = 1 - progress;
    const inward = profile.motion === 'implode';
    const radius = (inward ? 0.58 - travel * 0.5 : 0.2 + travel * profile.reach) * cell;
    node.alpha = life * life;
    node.scale.set(0.79 * (1 - travel * 0.83), 0.71 * (1 - travel * 0.83));
    graphics.circle(x, y, radius).stroke({ color: profile.color, alpha: life * 0.88, width: stroke * (1 + life) });

    for (const [index, fragment] of fragments.entries()) {
      const reach = cell * (0.20 + (inward ? 1 - travel : travel) * profile.reach * (0.64 + (index % 3) * 0.18));
      const px = x + fragment.dx * reach;
      const py = y + fragment.dy * reach + cell * progress * progress * 0.12;
      const size = cell * (0.028 + (index % 3) * 0.017) * (0.45 + life * 0.55);
      const color = index % 2 === 0 ? profile.color : profile.light;
      if (profile.motion === 'pop' || inward) {
        graphics.circle(px, py, size).fill({ color, alpha: life });
      } else if (profile.motion === 'discharge') {
        graphics.moveTo(px - fragment.dx * size, py - fragment.dy * size)
          .lineTo(px + fragment.dy * size, py - fragment.dx * size)
          .lineTo(px + fragment.dx * size * 2, py + fragment.dy * size * 2)
          .stroke({ color, alpha: life, width: stroke });
      } else {
        graphics.poly([px + fragment.dx * size * 1.9, py + fragment.dy * size * 1.9,
          px + fragment.dy * size, py - fragment.dx * size,
          px - fragment.dy * size, py + fragment.dx * size]).fill({ color, alpha: life });
      }
    }
  }

  async function animateExplosion(cascade: PlaybackCascade, generation: number, duration: number, reducedMotion: boolean) {
    const effects = new Graphics();
    const origins = planExplosion(cascade, reducedMotion);
    const cell = layout().cell;
    app?.stage.addChild(effects);

    try {
      await tween(duration, generation, (progress) => {
        effects.clear();
        for (const origin of origins) {
          const node = symbolNodes.get(positionKey(origin.position));
          if (node) drawExplosion(effects, origin, node, cell, progress, reducedMotion);
        }
      });
    } finally {
      if (!effects.destroyed) effects.destroy();
    }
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

  async function animateGravityPhase(cascade: PlaybackCascade, generation: number, duration: number, reducedMotion: boolean) {
    renderBoard(cascade.boardAfterRemoval);
    const plan = planCascadeMotion(cascade.boardAfterRemoval, cascade.boardAfterRefill, cascade.gravity);
    if (reducedMotion) {
      await pause(duration, generation);
      if (generation === playbackGeneration) renderBoard(plan.boardAfterGravity);
      return;
    }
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

  async function animateRefillPhase(cascade: PlaybackCascade, generation: number, duration: number, reducedMotion: boolean) {
    const plan = planCascadeMotion(cascade.boardAfterRemoval, cascade.boardAfterRefill, cascade.gravity);
    if (reducedMotion) {
      renderBoard(cascade.boardAfterRefill);
      const nodes = plan.spawnPositions.flatMap((position) => {
        const node = symbolNodes.get(positionKey(position));
        return node ? [node] : [];
      });
      await fadeSymbols(nodes, duration, generation);
      return;
    }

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
        settleDrop(move.node, local);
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
    cancelTween?.();
    playing = false;
    currentBoard = cloneBoard(board);
    renderBoard(board);
  }

  export function waitUntilReady(): Promise<void> {
    return ready ?? Promise.reject(new Error('Board renderer has not mounted'));
  }

  export async function playSequence(sequence: PlaybackSequence, options: PlaybackOptions = {}): Promise<void> {
    await waitUntilReady();
    if (!app || disposed) throw new Error('Board renderer is not ready');
    const generation = ++playbackGeneration;
    cancelTween?.();
    const reducedMotion = motionPreference?.matches === true;
    playing = true;
    stopSymbolIdle();
    resetSymbolIdlePose();
    const controller = new AnimationController({
      drop: async (context) => animateInitialDrop(
        context.sequence.initialBoard,
        generation,
        context.timings.initialDrop * context.motionScale,
        reducedMotion
      ),
      match: async (context) => animateMatch(
        cascadeFrom(context),
        generation,
        context.timings.matchGlow * context.motionScale,
        reducedMotion
      ),
      explode: async (context) => animateExplosion(
        cascadeFrom(context),
        generation,
        context.timings.explosion * context.motionScale,
        reducedMotion
      ),
      clear: async (context) => commitClear(
        cascadeFrom(context),
        generation,
        context.timings.clear * context.motionScale
      ),
      gravity: async (context) => animateGravityPhase(
        cascadeFrom(context),
        generation,
        context.timings.gravity * context.motionScale,
        reducedMotion
      ),
      refill: async (context) => animateRefillPhase(
        cascadeFrom(context),
        generation,
        context.timings.refill * context.motionScale,
        reducedMotion
      ),
      chain: async (context) => {
        const duration = context.timings.chainUpdate * context.motionScale;
        if (reducedMotion) await pause(duration, generation);
        else await animateChainPhase(generation, duration, context.chain ?? 1);
      },
      pause: async (durationMs) => pause(durationMs, generation)
    });

    try {
      await controller.play(sequence, {
        motionScale: Math.max(0, options.motionScale ?? 1),
        timings: reducedMotion ? REDUCED_MOTION_TIMINGS : undefined,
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
    motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onMotionPreferenceChange = () => {
      if (playing) return;
      if (motionPreference?.matches) {
        stopSymbolIdle();
        resetSymbolIdlePose();
        app?.render();
      } else {
        startSymbolIdle();
      }
    };
    motionPreference.addEventListener('change', onMotionPreferenceChange);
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
      if (cancelled) return;
      const scatterTexture = (await Assets.load(PUBLIC_ASSETS.scatter)) as Texture;
      if (cancelled) return;
      uploadedScatterTexture = scatterTexture;
      const boardTexture = await loadTransparentBoardTexture();
      if (cancelled) {
        boardTexture.destroy(true);
        return;
      }
      uploadedBoardTexture = boardTexture;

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

    ready = boot();
    void ready.catch(() => undefined);

    return () => {
      cancelled = true;
      disposed = true;
      playbackGeneration += 1;
      cancelTween?.();
      ready = null;
      motionPreference?.removeEventListener('change', onMotionPreferenceChange);
      motionPreference = null;
      stopSymbolIdle();
      resizeObserver?.disconnect();
      resizeObserver = null;
      clearStage();
      destroySymbolTextures();
      uploadedScatterTexture = null;
      uploadedBoardTexture?.destroy(true);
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
