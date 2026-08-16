<script lang="ts">
  import { Application, Assets, Container, Graphics, Rectangle, Sprite, Texture } from 'pixi.js';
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
    boardSize: number;
    boardX: number;
    boardY: number;
  };
  type MoveSpec = { node: Container; fromX: number; fromY: number; toX: number; toY: number };

  const BOARD_SIZE = 7;
  const PLASMA_GREEN = 0x7cff3b;
  const PLASMA_PURPLE = 0xb14cff;
  const UPLOADED_SYMBOL_SHEET = '/assets/symbols/uploaded-symbols-12.webp?v=584068bd';
  const UPLOADED_BOARD_PARTS = Array.from(
    { length: 8 },
    (_, index) => `/assets/board/parts/part${String(index).padStart(2, '0')}.b64?v=df2c5628`
  );

  // Exact centers of the 49 visible cells in the supplied 1254x1254 board artwork.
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
  let symbolTextures = new Map<SymbolId, Texture>();
  let symbolSheet: Texture | null = null;
  let boardTexture: Texture | null = null;
  let playbackGeneration = 0;
  let playing = false;
  let disposed = false;

  function getLayout(): Layout {
    const boardSize = Math.max(1, Math.min(viewportWidth, viewportHeight));
    return {
      cell: boardSize * 0.0825,
      boardSize,
      boardX: (viewportWidth - boardSize) / 2,
      boardY: (viewportHeight - boardSize) / 2
    };
  }

  function centerOf(row: number, col: number, metrics = getLayout()) {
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

  function clearStage(): void {
    if (!app) return;
    resetStage();
    for (const child of app.stage.removeChildren()) child.destroy({ children: true });
    symbolNodes = new Map();
  }

  function destroySymbolTextures(): void {
    for (const texture of symbolTextures.values()) texture.destroy();
    symbolTextures.clear();
  }

  function symbolTexture(symbol: SymbolId): Texture {
    const cached = symbolTextures.get(symbol);
    if (cached) return cached;
    if (!symbolSheet) throw new Error('Uploaded symbol artwork is not loaded');
    const frame = SYMBOL_FRAMES[symbol];
    const texture = new Texture({
      source: symbolSheet.source,
      frame: new Rectangle(frame.col * 96, frame.row * 96, 96, 96)
    });
    symbolTextures.set(symbol, texture);
    return texture;
  }

  async function loadBoardArtwork(): Promise<void> {
    const parts = await Promise.all(
      UPLOADED_BOARD_PARTS.map(async (url) => {
        const response = await fetch(url);
        if (!response.ok) throw new Error(`Failed to load board artwork part (${response.status})`);
        return (await response.text()).trim();
      })
    );
    const dataUrl = `data:image/webp;base64,${parts.join('')}`;
    boardTexture = (await Assets.load(dataUrl)) as Texture;
  }

  function createSymbol(symbol: SymbolId, row: number, col: number, metrics = getLayout()): Container {
    const center = centerOf(row, col, metrics);
    const node = new Container();
    const sprite = new Sprite(symbolTexture(symbol));
    const nativeSize = Math.max(sprite.texture.frame.width, sprite.texture.frame.height, 1);
    const targetSize = metrics.cell * 0.94;
    sprite.anchor.set(0.5);
    sprite.scale.set(targetSize / nativeSize);
    node.x = center.x;
    node.y = center.y;
    node.addChild(sprite);
    return node;
  }

  function renderBoard(board: Board): void {
    if (!app || !boardTexture) return;
    assertBoard(board);
    currentBoard = cloneBoard(board);
    clearStage();

    const metrics = getLayout();
    const background = new Sprite(boardTexture);
    background.x = metrics.boardX;
    background.y = metrics.boardY;
    background.width = metrics.boardSize;
    background.height = metrics.boardSize;

    const symbols = new Container();
    for (let row = 0; row < BOARD_SIZE; row += 1) {
      for (let col = 0; col < BOARD_SIZE; col += 1) {
        const symbol = board[row]?.[col];
        if (!symbol) continue;
        const node = createSymbol(symbol, row, col, metrics);
        symbols.addChild(node);
        symbolNodes.set(positionKey({ row, col }), node);
      }
    }

    app.stage.addChild(background, symbols);
    app.render();
  }

  function impactRing(position: Position, metrics: Layout, color: number): Graphics {
    const center = centerOf(position.row, position.col, metrics);
    const ring = new Graphics()
      .circle(0, 0, metrics.cell * 0.28)
      .stroke({ color, width: Math.max(2, metrics.cell * 0.035), alpha: 0.96 });
    ring.x = center.x;
    ring.y = center.y;
    ring.alpha = 0;
    ring.scale.set(0.5);
    return ring;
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

  async function animateInitialDrop(board: Board, generation: number, duration: number): Promise<void> {
    renderBoard(board);
    const metrics = getLayout();
    const moves: Array<MoveSpec & { row: number; col: number }> = [];

    for (let row = 0; row < BOARD_SIZE; row += 1) {
      for (let col = 0; col < BOARD_SIZE; col += 1) {
        const node = symbolNodes.get(positionKey({ row, col }));
        if (!node) continue;
        const target = centerOf(row, col, metrics);
        const startY = metrics.boardY - metrics.cell * (BOARD_SIZE - row + 0.8);
        node.y = startY;
        node.scale.set(0.82, 1.15);
        moves.push({ node, row, col, fromX: target.x, fromY: startY, toX: target.x, toY: target.y });
      }
    }

    await tween(duration, generation, (progress) => {
      for (const move of moves) {
        const delay = move.row * 0.03 + (move.col % 2) * 0.008;
        const local = Math.max(0, Math.min(1, (progress - delay) / Math.max(0.01, 1 - delay)));
        const landing = Math.max(0, Math.min(1, (local - 0.72) / 0.28));
        const impact = Math.sin(landing * Math.PI);
        move.node.y = lerp(move.fromY, move.toY, easeOutBack(local));
        move.node.scale.set(lerp(0.82, 1, local) + impact * 0.07, lerp(1.15, 1, local) - impact * 0.05);
      }
    });

    if (generation === playbackGeneration) renderBoard(board);
  }

  async function animateMatch(cascade: PlaybackCascade, generation: number, duration: number): Promise<void> {
    renderBoard(cascade.boardBefore);
    if (!app) return;
    const metrics = getLayout();
    const layer = new Container();
    const rings = cascade.removed.map((position, index) => {
      const ring = impactRing(position, metrics, index % 2 === 0 ? PLASMA_PURPLE : PLASMA_GREEN);
      layer.addChild(ring);
      return ring;
    });
    app.stage.addChild(layer);

    await tween(duration, generation, (progress) => {
      const pulse = Math.sin(progress * Math.PI);
      rings.forEach((ring, index) => {
        const local = Math.max(0, Math.min(1, progress * 1.12 - index * 0.012));
        ring.alpha = Math.sin(local * Math.PI) * 0.95;
        ring.scale.set(0.5 + local * 0.9);
      });
      for (const position of cascade.removed) {
        const node = symbolNodes.get(positionKey(position));
        if (node) node.scale.set(1 + pulse * 0.14);
      }
    });

    layer.destroy({ children: true });
  }

  async function animateExplosion(cascade: PlaybackCascade, generation: number, duration: number): Promise<void> {
    if (!app) return;
    const metrics = getLayout();
    const layer = new Container();
    const rings = cascade.removed.map((position) => {
      const ring = impactRing(position, metrics, 0xff8a2c);
      ring.alpha = 1;
      layer.addChild(ring);
      return ring;
    });
    app.stage.addChild(layer);

    await tween(duration, generation, (progress) => {
      const fade = 1 - easeOutCubic(progress);
      const shake = Math.sin(progress * Math.PI * 8) * (1 - progress) * Math.max(0.5, metrics.cell * 0.012);
      app!.stage.x = shake;
      app!.stage.y = -shake * 0.55;
      rings.forEach((ring) => {
        ring.alpha = fade;
        ring.scale.set(0.65 + easeOutCubic(progress) * 1.35);
      });
      for (const position of cascade.removed) {
        const node = symbolNodes.get(positionKey(position));
        if (!node) continue;
        node.alpha = fade;
        node.scale.set(1 + progress * 0.25);
      }
    });

    resetStage();
    layer.destroy({ children: true });
  }

  function clearRemoved(cascade: PlaybackCascade): void {
    for (const position of cascade.removed) {
      const key = positionKey(position);
      const node = symbolNodes.get(key);
      if (!node) continue;
      node.parent?.removeChild(node);
      node.destroy({ children: true });
      symbolNodes.delete(key);
    }
    app?.render();
  }

  async function animateGravity(cascade: PlaybackCascade, generation: number, duration: number): Promise<void> {
    const metrics = getLayout();
    const motion = planCascadeMotion(cascade.boardBefore, cascade.boardAfter, cascade.removed);
    const moves: MoveSpec[] = [];
    for (const move of motion.moves) {
      const node = symbolNodes.get(positionKey(move.from));
      if (!node) continue;
      const from = centerOf(move.from.row, move.from.col, metrics);
      const to = centerOf(move.to.row, move.to.col, metrics);
      moves.push({ node, fromX: from.x, fromY: from.y, toX: to.x, toY: to.y });
    }

    await tween(duration, generation, (progress) => {
      const eased = easeOutBack(progress);
      for (const move of moves) {
        const landing = Math.max(0, Math.min(1, (progress - 0.72) / 0.28));
        const impact = Math.sin(landing * Math.PI);
        move.node.x = lerp(move.fromX, move.toX, eased);
        move.node.y = lerp(move.fromY, move.toY, eased);
        move.node.scale.set(1 + impact * 0.06, 1 - impact * 0.04);
      }
    });
  }

  async function animateRefill(cascade: PlaybackCascade, generation: number, duration: number): Promise<void> {
    if (!app) return;
    const metrics = getLayout();
    const motion = planCascadeMotion(cascade.boardBefore, cascade.boardAfter, cascade.removed);
    const additions: MoveSpec[] = [];

    for (const spawn of motion.spawns) {
      const symbol = cascade.boardAfter[spawn.to.row]?.[spawn.to.col];
      if (!symbol) continue;
      const node = createSymbol(symbol, spawn.to.row, spawn.to.col, metrics);
      const target = centerOf(spawn.to.row, spawn.to.col, metrics);
      const startY = metrics.boardY - metrics.cell * (spawn.spawnDepth + 1.4);
      node.y = startY;
      node.alpha = 0.4;
      node.scale.set(0.78, 1.12);
      app.stage.addChild(node);
      additions.push({ node, fromX: target.x, fromY: startY, toX: target.x, toY: target.y });
    }

    await tween(duration, generation, (progress) => {
      const eased = easeOutBack(progress);
      for (const move of additions) {
        const landing = Math.max(0, Math.min(1, (progress - 0.74) / 0.26));
        const impact = Math.sin(landing * Math.PI);
        move.node.y = lerp(move.fromY, move.toY, eased);
        move.node.alpha = Math.min(1, 0.4 + progress * 0.75);
        move.node.scale.set(lerp(0.78, 1, progress) + impact * 0.07, lerp(1.12, 1, progress) - impact * 0.05);
      }
    });

    if (generation === playbackGeneration) renderBoard(cascade.boardAfter);
  }

  async function animateChain(cascade: PlaybackCascade, generation: number, duration: number): Promise<void> {
    if (!app) return;
    const profile = getChainVfxProfile(cascade.chainIndex);
    const metrics = getLayout();
    const layer = new Container();
    const positions = cascade.removed.length > 0 ? cascade.removed : [{ row: 3, col: 3 }];
    const rings = positions.map((position, index) => {
      const ring = impactRing(position, metrics, index % 2 === 0 ? profile.primaryColor : profile.secondaryColor);
      layer.addChild(ring);
      return ring;
    });
    app.stage.addChild(layer);

    await tween(duration, generation, (progress) => {
      const pulse = Math.sin(progress * Math.PI);
      rings.forEach((ring, index) => {
        const local = Math.max(0, Math.min(1, progress * 1.25 - index * 0.018));
        ring.alpha = Math.sin(local * Math.PI) * 0.72;
        ring.scale.set(0.8 + local * (0.65 + profile.intensity * 0.28));
      });
      app!.stage.scale.set(1 + pulse * 0.0025 * profile.intensity);
    });

    resetStage();
    layer.destroy({ children: true });
  }

  async function play(sequence: PlaybackSequence, options: PlaybackOptions = {}): Promise<void> {
    if (!app || playing) return;
    const generation = ++playbackGeneration;
    playing = true;
    const controller = new AnimationController({
      motionScale: options.motionScale,
      timings: options.timings,
      onStep: options.onStep
    });

    try {
      await controller.run(sequence, {
        initialDrop: (context: AnimationStepContext) => animateInitialDrop(sequence.initialBoard, generation, context.duration),
        matchGlow: (cascade: PlaybackCascade, context: AnimationStepContext) => animateMatch(cascade, generation, context.duration),
        explosion: (cascade: PlaybackCascade, context: AnimationStepContext) => animateExplosion(cascade, generation, context.duration),
        clear: async (cascade: PlaybackCascade) => clearRemoved(cascade),
        gravity: (cascade: PlaybackCascade, context: AnimationStepContext) => animateGravity(cascade, generation, context.duration),
        refill: (cascade: PlaybackCascade, context: AnimationStepContext) => animateRefill(cascade, generation, context.duration),
        chainUpdate: (cascade: PlaybackCascade, context: AnimationStepContext) => animateChain(cascade, generation, context.duration)
      });
      if (generation === playbackGeneration) renderBoard(sequence.finalBoard);
    } finally {
      playing = false;
    }
  }

  export function playSequence(sequence: PlaybackSequence, options: PlaybackOptions = {}): Promise<void> {
    return play(sequence, options);
  }

  export function setBoard(board: Board): void {
    playbackGeneration += 1;
    playing = false;
    renderBoard(board);
  }

  // BoardPlaybackPort compatibility: App/stateMachine call showBoard().
  export function showBoard(board: Board): void {
    setBoard(board);
  }

  onMount(() => {
    disposed = false;
    const pixi = new Application();
    app = pixi;

    const setup = async () => {
      await pixi.init({
        backgroundAlpha: 0,
        antialias: true,
        autoDensity: true,
        resolution: Math.min(window.devicePixelRatio || 1, 2)
      });
      if (disposed) {
        pixi.destroy(true, { children: true });
        return;
      }

      host.appendChild(pixi.canvas);
      symbolSheet = (await Assets.load(UPLOADED_SYMBOL_SHEET)) as Texture;
      await loadBoardArtwork();
      if (disposed) return;

      resizeObserver = new ResizeObserver((entries) => {
        const rect = entries[0]?.contentRect;
        if (!rect || !app) return;
        viewportWidth = Math.max(1, rect.width);
        viewportHeight = Math.max(1, rect.height);
        app.renderer.resize(viewportWidth, viewportHeight);
        if (currentBoard) renderBoard(currentBoard);
      });
      resizeObserver.observe(host);

      const rect = host.getBoundingClientRect();
      viewportWidth = Math.max(1, rect.width);
      viewportHeight = Math.max(1, rect.height);
      pixi.renderer.resize(viewportWidth, viewportHeight);
      renderBoard(initialBoard);
    };

    void setup();

    return () => {
      disposed = true;
      playbackGeneration += 1;
      resizeObserver?.disconnect();
      resizeObserver = null;
      destroySymbolTextures();
      symbolSheet = null;
      boardTexture = null;
      pixi.destroy(true, { children: true });
      app = null;
    };
  });
</script>

<div class="board-stage" bind:this={host}></div>

<style>
  .board-stage {
    width: 100%;
    height: 100%;
    min-width: 0;
    min-height: 0;
  }

  .board-stage :global(canvas) {
    display: block;
    width: 100%;
    height: 100%;
  }
</style>
