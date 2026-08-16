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
    gap: number;
    gridSize: number;
    offsetX: number;
    offsetY: number;
    boardSize: number;
    boardX: number;
    boardY: number;
  };
  type MoveSpec = { node: Container; fromX: number; fromY: number; toX: number; toY: number };
  type ImpactSpec = { node: Graphics; index: number };

  const BOARD_SIZE = 7;
  const PLASMA_GREEN = 0x7cff3b;
  const PLASMA_PURPLE = 0xb14cff;
  const UPLOADED_SYMBOL_SHEET = '/assets/symbols/uploaded-symbols-12.webp?v=584068bd';
  const UPLOADED_BOARD_PARTS = Array.from(
    { length: 8 },
    (_, index) => `/assets/board/parts/part${String(index).padStart(2, '0')}.b64?v=df2c5628`
  );
  const BOARD_CELL_X = [256, 384.5, 506.5, 626.5, 746, 867, 995.5].map((value) => value / 1254);
  const BOARD_CELL_Y = [252, 366.5, 480, 595.5, 713, 828.5, 941.5].map((value) => value / 1254);
  const UPLOADED_SYMBOL_FRAMES: Record<SymbolId, { col: number; row: number }> = {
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
  let uploadedBoardObjectUrl: string | null = null;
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
  }

  function getUploadedSymbolTexture(symbol: SymbolId): Texture {
    if (!uploadedSheetTexture) throw new Error('Uploaded symbol artwork is not loaded');
    const frame = UPLOADED_SYMBOL_FRAMES[symbol];
    return new Texture({
      source: uploadedSheetTexture.source,
      frame: new Rectangle(frame.col * 96, frame.row * 96, 96, 96)
    });
  }

  function getSymbolTexture(symbol: SymbolId): Texture {
    const cached = symbolTextureCache.get(symbol);
    if (cached) return cached;
    const texture = getUploadedSymbolTexture(symbol);
    symbolTextureCache.set(symbol, texture);
    return texture;
  }

  async function loadUploadedBoardTexture(): Promise<void> {
    const parts = await Promise.all(
      UPLOADED_BOARD_PARTS.map(async (url) => {
        const response = await fetch(url);
        if (!response.ok) throw new Error(`Failed to load board asset part: ${response.status}`);
        return (await response.text()).trim();
      })
    );
    const binary = atob(parts.join(''));
    const bytes = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
    const blob = new Blob([bytes], { type: 'image/webp' });
    uploadedBoardObjectUrl = URL.createObjectURL(blob);
    uploadedBoardTexture = await Assets.load(uploadedBoardObjectUrl);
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
    if (!app || !uploadedBoardTexture) return;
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

  function createImpactLayer(
    positions: Position[],
    metrics: Layout,
    colorA = PLASMA_PURPLE,
    colorB = PLASMA_GREEN
  ): { layer: Container; impacts: ImpactSpec[] } {
    const layer = new Container();
    const impacts: ImpactSpec[] = [];

    positions.forEach((position, index) => {
      const center = cellCenter(position.row, position.col, metrics);
      const ring = new Graphics();
      ring
        .circle(0, 0, metrics.cell * 0.23)
        .stroke({ color: index % 2 === 0 ? colorA : colorB, width: Math.max(2, metrics.cell * 0.032), alpha: 0.96 });
      ring
        .poly([
          0,
          -metrics.cell * 0.34,
          metrics.cell * 0.08,
          -metrics.cell * 0.08,
          metrics.cell * 0.34,
          0,
          metrics.cell * 0.08,
          metrics.cell * 0.08,
          0,
          metrics.cell * 0.34,
          -metrics.cell * 0.08,
          metrics.cell * 0.08,
          -metrics.cell * 0.34,
          0,
          -metrics.cell * 0.08,
          -metrics.cell * 0.08
        ])
        .stroke({ color: index % 2 === 0 ? colorB : colorA, width: Math.max(1, metrics.cell * 0.018), alpha: 0.7 });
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
        const startY = metrics.boardY - metrics.cell * (BOARD_SIZE - row + 0.85);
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
    const { layer, impacts } = createImpactLayer(cascade.removed, metrics);
    app.stage.addChild(layer);

    await tween(duration, generation, (progress) => {
      const pulse = Math.sin(progress * Math.PI);
      for (const impact of impacts) {
        const phase = Math.max(0, Math.min(1, progress * 1.12 - impact.index * 0.012));
        impact.node.alpha = Math.sin(phase * Math.PI) * 0.96;
        impact.node.scale.set(0.5 + phase * 0.85);
        impact.node.rotation = phase * 0.12 * (impact.index % 2 === 0 ? 1 : -1);
      }
      for (const position of cascade.removed) {
        const node = symbolNodes.get(positionKey(position));
        if (!node) continue;
        node.scale.set(1 + pulse * 0.14);
        node.rotation = pulse * 0.025 * (position.col % 2 === 0 ? -1 : 1);
      }
    });

    layer.destroy({ children: true });
    app.render();
  }

  async function animateExplosion(cascade: PlaybackCascade, generation: number, duration: number) {
    if (!app) return;
    const metrics = layout();
    const { layer, impacts } = createImpactLayer(cascade.removed, metrics, 0xff8a2c, PLASMA_PURPLE);
    app.stage.addChild(layer);

    await tween(duration, generation, (progress) => {
      const fade = 1 - easeOutCubic(progress);
      const shake = Math.sin(progress * Math.PI * 8) * (1 - progress) * Math.max(0.5, metrics.cell * 0.012);
      app!.stage.x = shake;
      app!.stage.y = -shake * 0.55;
      for (const impact of impacts) {
        impact.node.alpha = fade;
        impact.node.scale.set(0.65 + easeOutCubic(progress) * 1.25);
        impact.node.rotation = progress * 0.28 * (impact.index % 2 === 0 ? 1 : -1);
      }
      for (const position of cascade.removed) {
        const node = symbolNodes.get(positionKey(position));
        if (!node) continue;
        node.alpha = fade;
        node.scale.set(1 + progress * 0.26);
      }
    });

    resetStageTransform();
    layer.destroy({ children: true });
    app.render();
  }

  async function animateGravity(cascade: PlaybackCascade, generation: number, duration: number) {
    if (!app) return;
    const metrics = layout();
    const motion = planCascadeMotion(cascade.boardBefore, cascade.boardAfter, cascade.removed);
    const moves: MoveSpec[] = [];

    for (const move of motion.moves) {
      const node = symbolNodes.get(positionKey(move.from));
      if (!node) continue;
      const from = cellCenter(move.from.row, move.from.col, metrics);
      const to = cellCenter(move.to.row, move.to.col, metrics);
      moves.push({ node, fromX: from.x, fromY: from.y, toX: to.x, toY: to.y });
    }

    await tween(duration, generation, (progress) => {
      const eased = easeOutBack(progress);
      for (const move of moves) {
        const landing = Math.max(0, Math.min(1, (progress - 0.72) / 0.28));
        const impact = Math.sin(landing * Math.PI);
        move.node.x = lerp(move.fromX, move.toX, eased);
        move.node.y = lerp(move.fromY, move.toY, eased);
        move.node.scale.set(1 + impact * 0.065, 1 - impact * 0.045);
      }
    });
  }

  async function animateRefill(cascade: PlaybackCascade, generation: number, duration: number) {
    if (!app) return;
    const metrics = layout();
    const motion = planCascadeMotion(cascade.boardBefore, cascade.boardAfter, cascade.removed);
    const additions: MoveSpec[] = [];

    for (const spawn of motion.spawns) {
      const symbol = cascade.boardAfter[spawn.to.row]?.[spawn.to.col];
      if (!symbol) continue;
      const node = createSymbolNode(symbol, spawn.to.row, spawn.to.col, metrics);
      const target = cellCenter(spawn.to.row, spawn.to.col, metrics);
      const startY = metrics.boardY - metrics.cell * (spawn.spawnDepth + 1.4);
      node.x = target.x;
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

  async function animateChain(cascade: PlaybackCascade, generation: number, duration: number) {
    if (!app) return;
    const profile = getChainVfxProfile(cascade.chainIndex);
    const metrics = layout();
    const layer = new Container();
    const positions = cascade.removed.length > 0 ? cascade.removed : [{ row: 3, col: 3 }];
    const { impacts } = createImpactLayer(positions, metrics, profile.primaryColor, profile.secondaryColor);
    for (const impact of impacts) layer.addChild(impact.node);
    app.stage.addChild(layer);

    await tween(duration, generation, (progress) => {
      const pulse = Math.sin(progress * Math.PI);
      for (const impact of impacts) {
        const stagger = Math.max(0, Math.min(1, progress * 1.25 - impact.index * 0.018));
        impact.node.alpha = Math.sin(stagger * Math.PI) * 0.72;
        impact.node.scale.set(0.8 + stagger * (0.65 + profile.intensity * 0.28));
      }
      app!.stage.scale.set(1 + pulse * 0.0025 * profile.intensity);
    });

    app.stage.scale.set(1);
    layer.destroy({ children: true });
    app.render();
  }

  async function play(sequence: PlaybackSequence, options: PlaybackOptions = {}) {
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
        initialDrop: (context: AnimationStepContext) =>
          animateInitialDrop(sequence.initialBoard, generation, context.duration),
        matchGlow: (cascade: PlaybackCascade, context: AnimationStepContext) =>
          animateMatch(cascade, generation, context.duration),
        explosion: (cascade: PlaybackCascade, context: AnimationStepContext) =>
          animateExplosion(cascade, generation, context.duration),
        clear: async (cascade: PlaybackCascade) => {
          if (generation === playbackGeneration) renderBoard(cascade.boardBefore);
        },
        gravity: (cascade: PlaybackCascade, context: AnimationStepContext) =>
          animateGravity(cascade, generation, context.duration),
        refill: (cascade: PlaybackCascade, context: AnimationStepContext) =>
          animateRefill(cascade, generation, context.duration),
        chainUpdate: (cascade: PlaybackCascade, context: AnimationStepContext) =>
          animateChain(cascade, generation, context.duration)
      });
      if (generation === playbackGeneration) renderBoard(sequence.finalBoard);
    } finally {
      playing = false;
    }
  }

  export function playSequence(sequence: PlaybackSequence, options: PlaybackOptions = {}) {
    return play(sequence, options);
  }

  export function setBoard(board: Board) {
    playbackGeneration += 1;
    playing = false;
    renderBoard(board);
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
      uploadedSheetTexture = await Assets.load(UPLOADED_SYMBOL_SHEET);
      await loadUploadedBoardTexture();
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
      uploadedSheetTexture = null;
      uploadedBoardTexture = null;
      if (uploadedBoardObjectUrl) {
        URL.revokeObjectURL(uploadedBoardObjectUrl);
        uploadedBoardObjectUrl = null;
      }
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
