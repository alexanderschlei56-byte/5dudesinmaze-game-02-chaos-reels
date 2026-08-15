<script lang="ts">
  import { Application, Container, Graphics, Rectangle, Sprite, type Texture } from 'pixi.js';
  import { onMount } from 'svelte';
  import { AnimationController } from './animation/AnimationController';
  import { planCascadeMotion } from './animation/boardMotion';
  import { getChainVfxProfile } from './animation/chainVfx';
  import { easeOutBack, easeOutCubic, lerp } from './animation/easing';
  import type { AnimationStepContext } from './animation/types';
  import { createChaosSymbol } from './symbolArt';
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

  type Layout = { cell: number; gap: number; gridSize: number; offsetX: number; offsetY: number };
  type MoveSpec = { node: Container; fromX: number; fromY: number; toX: number; toY: number };

  const BOARD_SIZE = 7;

  let host: HTMLDivElement;
  let app: Application | null = null;
  let resizeObserver: ResizeObserver | null = null;
  let viewportWidth = 1;
  let viewportHeight = 1;
  let currentBoard: Board | null = null;
  let symbolNodes = new Map<string, Container>();
  let symbolTextureCache = new Map<SymbolId, Texture>();
  let symbolTextureRadius = -1;
  let boardTexture: Texture | null = null;
  let boardTextureKey = '';
  let playbackGeneration = 0;
  let playing = false;
  let disposed = false;

  function layout(): Layout {
    const size = Math.max(1, Math.min(viewportWidth, viewportHeight));
    const gap = Math.max(2, size * 0.008);
    const padding = Math.max(4, size * 0.018);
    const cell = Math.max(1, (size - padding * 2 - gap * (BOARD_SIZE - 1)) / BOARD_SIZE);
    const gridSize = cell * BOARD_SIZE + gap * (BOARD_SIZE - 1);
    return { cell, gap, gridSize, offsetX: (viewportWidth - gridSize) / 2, offsetY: (viewportHeight - gridSize) / 2 };
  }

  function cellCenter(row: number, col: number, metrics = layout()) {
    return {
      x: metrics.offsetX + col * (metrics.cell + metrics.gap) + metrics.cell / 2,
      y: metrics.offsetY + row * (metrics.cell + metrics.gap) + metrics.cell / 2
    };
  }

  function boardRim(metrics: Layout): number {
    return Math.max(2, metrics.cell * 0.035);
  }

  function textureResolution(): number {
    return Math.min(window.devicePixelRatio || 1, 2);
  }

  function clearStage() {
    if (!app) return;
    for (const child of app.stage.removeChildren()) child.destroy({ children: true });
    symbolNodes = new Map();
  }

  function destroySymbolTextures(): void {
    for (const texture of symbolTextureCache.values()) texture.destroy();
    symbolTextureCache.clear();
    symbolTextureRadius = -1;
  }

  function destroyBoardTexture(): void {
    boardTexture?.destroy();
    boardTexture = null;
    boardTextureKey = '';
  }

  function getSymbolTexture(symbol: SymbolId, radius: number): Texture {
    if (!app) throw new Error('Board renderer is not ready');

    const radiusKey = Math.max(1, Math.round(radius));
    if (symbolTextureRadius !== radiusKey) {
      destroySymbolTextures();
      symbolTextureRadius = radiusKey;
    }

    const cached = symbolTextureCache.get(symbol);
    if (cached) return cached;

    const art = createChaosSymbol(symbol, radiusKey);
    const extent = Math.max(2, radiusKey * 1.14);
    const texture = app.renderer.generateTexture({
      target: art,
      frame: new Rectangle(-extent, -extent, extent * 2, extent * 2),
      resolution: textureResolution(),
      antialias: true
    });
    art.destroy({ children: true });
    symbolTextureCache.set(symbol, texture);
    return texture;
  }

  function getBoardTexture(metrics: Layout): Texture {
    if (!app) throw new Error('Board renderer is not ready');

    const key = [metrics.cell, metrics.gap, metrics.gridSize]
      .map((value) => Math.round(value * 100))
      .join(':');
    if (boardTexture && boardTextureKey === key) return boardTexture;

    destroyBoardTexture();
    const rim = boardRim(metrics);
    const frameSize = metrics.gridSize + rim * 2;
    const art = new Graphics();

    art
      .roundRect(0, 0, frameSize, frameSize, Math.max(8, metrics.cell * 0.16))
      .fill({ color: 0x0a0710, alpha: 0.98 })
      .stroke({ color: 0x7cff3b, width: Math.max(2, metrics.cell * 0.028), alpha: 0.52 });
    art
      .roundRect(
        rim * 1.65,
        rim * 1.65,
        metrics.gridSize - rim * 1.3,
        metrics.gridSize - rim * 1.3,
        Math.max(7, metrics.cell * 0.13)
      )
      .stroke({ color: 0xb14cff, width: Math.max(1, metrics.cell * 0.018), alpha: 0.5 });

    for (let row = 0; row < BOARD_SIZE; row += 1) {
      for (let col = 0; col < BOARD_SIZE; col += 1) {
        const x = rim + col * (metrics.cell + metrics.gap);
        const y = rim + row * (metrics.cell + metrics.gap);
        const accent = (row + col) % 2 === 0 ? 0x5a2b7e : 0x315f45;
        art
          .roundRect(x, y, metrics.cell, metrics.cell, Math.max(5, metrics.cell * 0.12))
          .fill({ color: 0x130d1a, alpha: 0.97 })
          .stroke({ color: accent, width: Math.max(1, metrics.cell * 0.018), alpha: 0.78 });
        art
          .roundRect(
            x + metrics.cell * 0.055,
            y + metrics.cell * 0.055,
            metrics.cell * 0.89,
            metrics.cell * 0.89,
            Math.max(4, metrics.cell * 0.09)
          )
          .stroke({ color: 0xffffff, width: Math.max(1, metrics.cell * 0.008), alpha: 0.08 });
      }
    }

    boardTexture = app.renderer.generateTexture({
      target: art,
      frame: new Rectangle(0, 0, frameSize, frameSize),
      resolution: textureResolution(),
      antialias: true
    });
    boardTextureKey = key;
    art.destroy();
    return boardTexture;
  }

  function createSymbolNode(symbol: SymbolId, row: number, col: number, metrics = layout()): Container {
    const radius = metrics.cell * 0.4;
    const center = cellCenter(row, col, metrics);
    const node = new Container();
    const sprite = new Sprite(getSymbolTexture(symbol, radius));
    const nativeSize = Math.max(sprite.texture.frame.width, sprite.texture.frame.height, 1);
    const targetSize = metrics.cell * 0.88;
    sprite.anchor.set(0.5);
    sprite.scale.set(targetSize / nativeSize);
    node.x = center.x;
    node.y = center.y;
    node.addChild(sprite);
    return node;
  }

  function renderBoard(board: Board) {
    if (!app) return;
    assertBoard(board);
    currentBoard = cloneBoard(board);
    clearStage();

    const metrics = layout();
    const rim = boardRim(metrics);
    const frameSize = metrics.gridSize + rim * 2;
    const boardSprite = new Sprite(getBoardTexture(metrics));
    const symbols = new Container();
    boardSprite.x = metrics.offsetX - rim;
    boardSprite.y = metrics.offsetY - rim;
    boardSprite.width = frameSize;
    boardSprite.height = frameSize;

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
        if (progress >= 1) {
          resolve();
          return;
        }
        requestAnimationFrame(frame);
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
        const startY = metrics.offsetY - metrics.cell * (BOARD_SIZE - row + 0.75);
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

  function moveSpecForPosition(from: Position, to: Position): MoveSpec {
    const node = symbolNodes.get(positionKey(from));
    if (!node) throw new Error(`Missing visual survivor at ${from.row}:${from.col}`);
    const target = cellCenter(to.row, to.col);
    return { node, fromX: node.x, fromY: node.y, toX: target.x, toY: target.y };
  }

  async function animateGravityPhase(cascade: PlaybackCascade, generation: number, duration: number) {
    renderBoard(cascade.boardAfterRemoval);
    const plan = planCascadeMotion(cascade.boardAfterRemoval, cascade.boardAfterRefill, cascade.gravity);
    const moves = plan.survivorMoves.map((move) => moveSpecForPosition(move.from, move.to));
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
        ? metrics.offsetY - metrics.cell * (1.25 + index / BOARD_SIZE)
        : metrics.offsetY + metrics.gridSize + metrics.cell * (1.25 + index / BOARD_SIZE);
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
      requestAnimationFrame(resize);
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
      destroyBoardTexture();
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