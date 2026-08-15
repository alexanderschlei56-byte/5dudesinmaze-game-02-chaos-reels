<script lang="ts">
  import { Application, Assets, Container, Graphics, Rectangle, Sprite, Texture } from 'pixi.js';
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
  type ImpactSpec = { node: Graphics; index: number };

  const BOARD_SIZE = 7;
  const PLASMA_GREEN = 0x7cff3b;
  const PLASMA_PURPLE = 0xb14cff;
  const REACTOR_ORANGE = 0xff7a2f;
  const GOLD = 0xffd66b;
  const UPLOADED_SYMBOL_SHEET = '/assets/symbols/uploaded-symbols-10.webp';
  const UPLOADED_SYMBOL_FRAMES: Partial<Record<SymbolId, { col: number; row: number }>> = {
    chaos: { col: 0, row: 0 },
    bomb: { col: 1, row: 0 },
    wild: { col: 2, row: 0 },
    plasma: { col: 3, row: 0 },
    orb: { col: 4, row: 0 },
    crystal: { col: 0, row: 1 },
    core: { col: 1, row: 1 },
    diamond: { col: 2, row: 1 },
    crown: { col: 3, row: 1 },
    lightning: { col: 4, row: 1 }
  };

  let host: HTMLDivElement;
  let app: Application | null = null;
  let resizeObserver: ResizeObserver | null = null;
  let viewportWidth = 1;
  let viewportHeight = 1;
  let currentBoard: Board | null = null;
  let symbolNodes = new Map<string, Container>();
  let symbolTextureCache = new Map<SymbolId, Texture>();
  let symbolTextureRadius = -1;
  let uploadedSheetTexture: Texture | null = null;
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

  function resetStageTransform(): void {
    if (!app) return;
    app.stage.x = 0;
    app.stage.y = 0;
    app.stage.rotation = 0;
  }

  function clearStage() {
    if (!app) return;
    resetStageTransform();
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

  function getUploadedSymbolTexture(symbol: SymbolId): Texture | null {
    const frame = UPLOADED_SYMBOL_FRAMES[symbol];
    if (!frame || !uploadedSheetTexture) return null;
    const source = uploadedSheetTexture.source;
    return new Texture({
      source,
      frame: new Rectangle(frame.col * 256, frame.row * 256, 256, 256)
    });
  }

  function getSymbolTexture(symbol: SymbolId, radius: number): Texture {
    if (!app) throw new Error('Board renderer is not ready');

    const cached = symbolTextureCache.get(symbol);
    if (cached) return cached;

    const uploaded = getUploadedSymbolTexture(symbol);
    if (uploaded) {
      symbolTextureCache.set(symbol, uploaded);
      return uploaded;
    }

    // The user supplied exact artwork for 10 of 12 symbols. Keep the existing
    // Comet/Multiplier fallback only until those two exact files are supplied.
    const radiusKey = Math.max(1, Math.round(radius));
    if (symbolTextureRadius !== radiusKey) symbolTextureRadius = radiusKey;
    const art = createChaosSymbol(symbol, radiusKey);
    const extent = Math.max(2, radiusKey * 1.2);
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
      .fill({ color: 0x08060d, alpha: 0.99 })
      .stroke({ color: PLASMA_GREEN, width: Math.max(2, metrics.cell * 0.032), alpha: 0.7 });
    art
      .roundRect(
        rim * 1.45,
        rim * 1.45,
        metrics.gridSize - rim * 0.9,
        metrics.gridSize - rim * 0.9,
        Math.max(7, metrics.cell * 0.13)
      )
      .stroke({ color: PLASMA_PURPLE, width: Math.max(1, metrics.cell * 0.02), alpha: 0.64 });

    const stripeHeight = Math.max(3, metrics.cell * 0.055);
    for (let index = 0; index < 6; index += 1) {
      const x = rim + metrics.cell * 0.12 + index * metrics.cell * 0.18;
      art.poly([
        x, rim + metrics.cell * 0.02,
        x + metrics.cell * 0.1, rim + metrics.cell * 0.02,
        x + metrics.cell * 0.02, rim + stripeHeight,
        x - metrics.cell * 0.08, rim + stripeHeight
      ]).fill({ color: index % 2 === 0 ? GOLD : 0x29132f, alpha: 0.82 });
    }

    for (let row = 0; row < BOARD_SIZE; row += 1) {
      for (let col = 0; col < BOARD_SIZE; col += 1) {
        const x = rim + col * (metrics.cell + metrics.gap);
        const y = rim + row * (metrics.cell + metrics.gap);
        const accent = (row + col) % 2 === 0 ? 0x6b318d : 0x2e6948;
        art
          .roundRect(x, y, metrics.cell, metrics.cell, Math.max(5, metrics.cell * 0.12))
          .fill({ color: 0x130d1a, alpha: 0.98 })
          .stroke({ color: accent, width: Math.max(1, metrics.cell * 0.02), alpha: 0.9 });
        art
          .roundRect(
            x + metrics.cell * 0.055,
            y + metrics.cell * 0.055,
            metrics.cell * 0.89,
            metrics.cell * 0.89,
            Math.max(4, metrics.cell * 0.09)
          )
          .stroke({ color: 0xffffff, width: Math.max(1, metrics.cell * 0.008), alpha: 0.1 });

        const rivetRadius = Math.max(1, metrics.cell * 0.018);
        art.circle(x + metrics.cell * 0.12, y + metrics.cell * 0.12, rivetRadius).fill({ color: 0x7a6c82, alpha: 0.72 });
        art.circle(x + metrics.cell * 0.88, y + metrics.cell * 0.88, rivetRadius).fill({ color: 0x7a6c82, alpha: 0.58 });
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
    const radius = metrics.cell * 0.43;
    const center = cellCenter(row, col, metrics);
    const node = new Container();
    const sprite = new Sprite(getSymbolTexture(symbol, radius));
    const nativeSize = Math.max(sprite.texture.frame.width, sprite.texture.frame.height, 1);
    const targetSize = metrics.cell * 0.92;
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

  function createImpactLayer(positions: Position[], metrics: Layout, colorA = PLASMA_PURPLE, colorB = PLASMA_GREEN): { layer: Container; impacts: ImpactSpec[] } {
    const layer = new Container();
    const impacts: ImpactSpec[] = [];

    positions.forEach((position, index) => {
      const center = cellCenter(position.row, position.col, metrics);
      const ring = new Graphics();
      ring.circle(0, 0, metrics.cell * 0.23)
        .stroke({ color: index % 2 === 0 ? colorA : colorB, width: Math.max(2, metrics.cell * 0.032), alpha: 0.96 });
      ring.poly([
        0, -metrics.cell * 0.34,
        metrics.cell * 0.08, -metrics.cell * 0.08,
        metrics.cell * 0.34, 0,
        metrics.cell * 0.08, metrics.cell * 0.08,
        0, metrics.cell * 0.34,
        -metrics.cell * 0.08, metrics.cell * 0.08,
        -metrics.cell * 0.34, 0,
        -metrics.cell * 0.08, -metrics.cell * 0.08
      ]).stroke({ color: index % 2 === 0 ? colorB : colorA, width: Math.max(1, metrics.cell * 0.018), alpha: 0.7 });
      ring.x = center.x;
      ring.y = center.y;
      ring.scale.set(0.45);
      ring.alpha = 0;
      layer.addChild(ring);
      impacts.push({ node: ring, index });
    });

    return { layer, impacts };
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
    const moves: Array<MoveSpec & { row: number; col: number }> = [];

    for (let row = 0; row < BOARD_SIZE; row += 1) {
      for (let col = 0; col < BOARD_SIZE; col += 1) {
        const node = symbolNodes.get(positionKey({ row, col }));
        if (!node) continue;
        const target = cellCenter(row, col, metrics);
        const startY = metrics.offsetY - metrics.cell * (BOARD_SIZE - row + 0.85);
        node.x = target.x;
        node.y = startY;
        node.scale.set(0.82, 1.16);
        node.rotation = (col % 2 === 0 ? -1 : 1) * 0.035;
        moves.push({ node, row, col, fromX: target.x, fromY: startY, toX: target.x, toY: target.y });
      }
    }

    app?.render();
    await tween(duration, generation, (progress) => {
      for (const move of moves) {
        const delay = move.row * 0.03 + (move.col % 2) * 0.008;
        const local = Math.max(0, Math.min(1, (progress - delay) / Math.max(0.01, 1 - delay)));
        const landing = Math.max(0, Math.min(1, (local - 0.72) / 0.28));
        const impact = Math.sin(landing * Math.PI);
        move.node.y = lerp(move.fromY, move.toY, easeOutBack(local));
        move.node.scale.set(lerp(0.82, 1, local) + impact * 0.08, lerp(1.16, 1, local) - impact * 0.07);
        move.node.rotation = lerp((move.col % 2 === 0 ? -1 : 1) * 0.035, 0, easeOutCubic(local));
      }
    });

    for (const move of moves) {
      move.node.scale.set(1);
      move.node.rotation = 0;
    }
    if (generation === playbackGeneration) renderBoard(board);
  }

  async function animateMatch(cascade: PlaybackCascade, generation: number, duration: number) {
    renderBoard(cascade.boardBefore);
    if (!app) return;

    const metrics = layout();
    const nodes = cascade.removedCells
      .map((position) => symbolNodes.get(positionKey(position)))
      .filter((node): node is Container => Boolean(node));
    const { layer, impacts } = createImpactLayer(cascade.removedCells, metrics);
    app.stage.addChild(layer);

    try {
      await tween(duration, generation, (progress) => {
        const punch = Math.sin(progress * Math.PI);
        for (const [index, node] of nodes.entries()) {
          node.scale.set(1 + punch * 0.16);
          node.rotation = Math.sin(progress * Math.PI * 2 + index * 0.7) * 0.025 * punch;
          node.alpha = 1;
        }
        for (const impact of impacts) {
          const delay = Math.min(0.25, impact.index * 0.018);
          const local = Math.max(0, Math.min(1, (progress - delay) / Math.max(0.01, 1 - delay)));
          impact.node.alpha = Math.sin(local * Math.PI) * 0.9;
          impact.node.scale.set(0.45 + easeOutCubic(local) * 1.1);
          impact.node.rotation = local * 0.38 * (impact.index % 2 === 0 ? 1 : -1);
        }
      });
    } finally {
      layer.destroy({ children: true });
      for (const node of nodes) {
        node.scale.set(1);
        node.rotation = 0;
      }
    }
  }

  async function animateExplosion(cascade: PlaybackCascade, generation: number, duration: number) {
    if (!app) return;
    const metrics = layout();
    const nodes = cascade.removedCells
      .map((position) => symbolNodes.get(positionKey(position)))
      .filter((node): node is Container => Boolean(node));
    const { layer, impacts } = createImpactLayer(cascade.removedCells, metrics, REACTOR_ORANGE, PLASMA_PURPLE);
    app.stage.addChild(layer);

    try {
      await tween(duration, generation, (progress) => {
        const eased = easeOutCubic(progress);
        const flash = Math.sin(Math.min(1, progress * 1.5) * Math.PI);
        app!.stage.x = Math.sin(progress * Math.PI * 7) * metrics.cell * 0.018 * (1 - progress);
        app!.stage.y = Math.cos(progress * Math.PI * 8) * metrics.cell * 0.012 * (1 - progress);
        for (const [index, node] of nodes.entries()) {
          node.alpha = 1 - eased;
          node.scale.set(1 + flash * 0.28 - eased * 0.82);
          node.rotation = (index % 2 === 0 ? 1 : -1) * eased * 0.11;
        }
        for (const impact of impacts) {
          const local = Math.max(0, Math.min(1, progress * 1.25));
          impact.node.alpha = (1 - local) * 0.92;
          impact.node.scale.set(0.5 + easeOutCubic(local) * 1.7);
          impact.node.rotation = local * 0.7 * (impact.index % 2 === 0 ? 1 : -1);
        }
      });
    } finally {
      resetStageTransform();
      layer.destroy({ children: true });
    }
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
      const eased = easeOutBack(progress);
      const settle = Math.sin(progress * Math.PI) * 0.025;
      for (const [index, move] of moves.entries()) {
        move.node.x = lerp(move.fromX, move.toX, eased);
        move.node.y = lerp(move.fromY, move.toY, eased);
        move.node.rotation = (index % 2 === 0 ? 1 : -1) * settle;
      }
    });
    for (const move of moves) move.node.rotation = 0;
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
        ? metrics.offsetY - metrics.cell * (1.4 + index / BOARD_SIZE)
        : metrics.offsetY + metrics.gridSize + metrics.cell * (1.4 + index / BOARD_SIZE);
      node.x = target.x;
      node.y = startY;
      node.scale.set(0.86, 1.12);
      app?.stage.addChild(node);
      moves.push({ node, order: index, fromX: target.x, fromY: startY, toX: target.x, toY: target.y });
    });

    app?.render();
    await tween(duration, generation, (progress) => {
      for (const move of moves) {
        const delay = Math.min(0.25, move.order * 0.01);
        const local = Math.max(0, Math.min(1, (progress - delay) / Math.max(0.01, 1 - delay)));
        const landing = Math.max(0, Math.min(1, (local - 0.68) / 0.32));
        const impact = Math.sin(landing * Math.PI);
        move.node.y = lerp(move.fromY, move.toY, easeOutBack(local));
        move.node.scale.set(lerp(0.86, 1, local) + impact * 0.09, lerp(1.12, 1, local) - impact * 0.06);
      }
    });
    for (const move of moves) move.node.scale.set(1);
    if (generation === playbackGeneration) renderBoard(cascade.boardAfterRefill);
  }

  async function animateChainPhase(generation: number, duration: number, chain: number) {
    const profile = getChainVfxProfile(chain);
    const metrics = layout();
    const entries = [...symbolNodes.entries()];
    await tween(duration, generation, (progress) => {
      for (const [key, node] of entries) {
        const [row, col] = key.split(':').map(Number);
        const distance = Math.abs(row - 3) + Math.abs(col - 3);
        const local = Math.max(0, Math.min(1, progress * 1.45 - distance * 0.055));
        const wave = Math.sin(local * Math.PI);
        const strength = profile.chaosTransition ? 0.18 : profile.pulseScale - 1;
        node.scale.set(1 + wave * strength);
        node.rotation = (col % 2 === 0 ? 1 : -1) * wave * (profile.chaosTransition ? 0.045 : 0.012);
        node.alpha = Math.min(1, 0.92 + profile.glowAlpha * 0.08 * wave);
      }
      if (profile.chaosTransition && app) {
        app.stage.x = Math.sin(progress * Math.PI * 6) * metrics.cell * 0.012 * (1 - progress);
      }
    });
    resetStageTransform();
    for (const [, node] of entries) {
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

      uploadedSheetTexture = await Assets.load<Texture>(UPLOADED_SYMBOL_SHEET);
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
      uploadedSheetTexture = null;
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
