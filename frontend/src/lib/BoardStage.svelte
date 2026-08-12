<script lang="ts">
  import { Application, Container, Graphics } from 'pixi.js';
  import { onMount } from 'svelte';
  import {
    assertBoard,
    assertPlaybackSequence,
    cloneBoard,
    positionKey,
    type Board,
    type GravityDirection,
    type PlaybackCascade,
    type PlaybackOptions,
    type PlaybackSequence,
    type SymbolId
  } from './outcome';

  export let initialBoard: Board;

  type Layout = {
    cell: number;
    gap: number;
    gridSize: number;
    offsetX: number;
    offsetY: number;
  };

  type MoveSpec = {
    node: Container;
    fromX: number;
    fromY: number;
    toX: number;
    toY: number;
  };

  const BOARD_SIZE = 7;
  const SYMBOL_STYLE: Record<SymbolId, { color: number; sides: number; rotation?: number }> = {
    plasma: { color: 0x36e0df, sides: 8 },
    orb: { color: 0x6c8dff, sides: 12 },
    crystal: { color: 0x9a6cff, sides: 4, rotation: Math.PI / 4 },
    core: { color: 0xff5cca, sides: 6 },
    diamond: { color: 0x59d98e, sides: 4, rotation: Math.PI / 4 },
    crown: { color: 0xffc247, sides: 5, rotation: -Math.PI / 2 },
    lightning: { color: 0xff795f, sides: 3, rotation: -Math.PI / 2 },
    comet: { color: 0x50b7ff, sides: 7 },
    wild: { color: 0xffffff, sides: 5, rotation: -Math.PI / 2 },
    bomb: { color: 0xf45b69, sides: 12 },
    chaos: { color: 0xd85bff, sides: 8, rotation: Math.PI / 8 },
    multiplier: { color: 0x76f28d, sides: 6, rotation: Math.PI / 6 }
  };

  let host: HTMLDivElement;
  let app: Application | null = null;
  let resizeObserver: ResizeObserver | null = null;
  let viewportWidth = 1;
  let viewportHeight = 1;
  let currentBoard: Board | null = null;
  let symbolNodes = new Map<string, Container>();
  let playbackGeneration = 0;
  let playing = false;
  let disposed = false;

  function layout(): Layout {
    const size = Math.max(1, Math.min(viewportWidth, viewportHeight));
    const gap = Math.max(2, size * 0.008);
    const padding = Math.max(4, size * 0.018);
    const cell = Math.max(1, (size - padding * 2 - gap * (BOARD_SIZE - 1)) / BOARD_SIZE);
    const gridSize = cell * BOARD_SIZE + gap * (BOARD_SIZE - 1);

    return {
      cell,
      gap,
      gridSize,
      offsetX: (viewportWidth - gridSize) / 2,
      offsetY: (viewportHeight - gridSize) / 2
    };
  }

  function cellCenter(row: number, col: number, metrics = layout()) {
    return {
      x: metrics.offsetX + col * (metrics.cell + metrics.gap) + metrics.cell / 2,
      y: metrics.offsetY + row * (metrics.cell + metrics.gap) + metrics.cell / 2
    };
  }

  function clearStage() {
    if (!app) return;
    for (const child of app.stage.removeChildren()) {
      child.destroy({ children: true });
    }
    symbolNodes = new Map();
  }

  function createSymbolNode(symbol: SymbolId, row: number, col: number, metrics = layout()): Container {
    const style = SYMBOL_STYLE[symbol];
    const radius = metrics.cell * 0.31;
    const node = new Container();
    const center = cellCenter(row, col, metrics);
    node.x = center.x;
    node.y = center.y;

    const glow = new Graphics();
    glow.circle(0, 0, radius * 1.18).fill({ color: style.color, alpha: 0.12 });

    const body = new Graphics();
    body
      .roundPoly(0, 0, radius, style.sides, Math.max(1, radius * 0.12), style.rotation ?? 0)
      .fill({ color: style.color, alpha: symbol === 'wild' ? 0.94 : 0.84 })
      .stroke({ color: 0xffffff, width: Math.max(1, metrics.cell * 0.018), alpha: 0.28 });

    const mark = new Graphics();
    if (symbol === 'wild') {
      mark.circle(0, 0, radius * 0.37).stroke({ color: 0x6b4cff, width: Math.max(2, metrics.cell * 0.045), alpha: 0.9 });
    } else if (symbol === 'bomb') {
      mark.circle(0, 0, radius * 0.42).fill({ color: 0x1a1320, alpha: 0.72 });
      mark.roundRect(radius * 0.2, -radius * 0.78, radius * 0.18, radius * 0.42, radius * 0.08).fill({ color: 0xffd36a, alpha: 0.9 });
    } else if (symbol === 'chaos') {
      mark.circle(0, 0, radius * 0.5).stroke({ color: 0xffffff, width: Math.max(1, metrics.cell * 0.025), alpha: 0.7 });
      mark.circle(0, 0, radius * 0.18).fill({ color: 0x10051d, alpha: 0.8 });
    } else if (symbol === 'multiplier') {
      const bar = Math.max(2, metrics.cell * 0.045);
      mark.roundRect(-radius * 0.48, -bar / 2, radius * 0.96, bar, bar / 2).fill({ color: 0x0b2212, alpha: 0.82 });
      mark.roundRect(-bar / 2, -radius * 0.48, bar, radius * 0.96, bar / 2).fill({ color: 0x0b2212, alpha: 0.82 });
    } else {
      mark.circle(0, 0, radius * 0.2).fill({ color: 0x0b1020, alpha: 0.45 });
    }

    node.addChild(glow, body, mark);
    return node;
  }

  function renderBoard(board: Board) {
    if (!app) return;
    assertBoard(board);
    currentBoard = cloneBoard(board);
    clearStage();

    const metrics = layout();
    const grid = new Container();
    const symbols = new Container();

    for (let row = 0; row < BOARD_SIZE; row += 1) {
      for (let col = 0; col < BOARD_SIZE; col += 1) {
        const x = metrics.offsetX + col * (metrics.cell + metrics.gap);
        const y = metrics.offsetY + row * (metrics.cell + metrics.gap);
        const tile = new Graphics();
        tile
          .roundRect(x, y, metrics.cell, metrics.cell, Math.max(5, metrics.cell * 0.12))
          .fill({ color: 0x111727, alpha: 0.95 })
          .stroke({ color: 0x2b3658, width: Math.max(1, metrics.cell * 0.018), alpha: 0.72 });
        grid.addChild(tile);

        const symbol = board[row]?.[col];
        if (!symbol) continue;
        const node = createSymbolNode(symbol, row, col, metrics);
        symbols.addChild(node);
        symbolNodes.set(positionKey({ row, col }), node);
      }
    }

    app.stage.addChild(grid, symbols);
    app.render();
  }

  function easingOutCubic(t: number): number {
    return 1 - Math.pow(1 - t, 3);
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

  async function animateHighlight(cascade: PlaybackCascade, generation: number, scale: number) {
    const nodes = cascade.removedCells
      .map((position) => symbolNodes.get(positionKey(position)))
      .filter((node): node is Container => Boolean(node));

    await tween(180 * scale, generation, (progress) => {
      const pulse = 1 + Math.sin(progress * Math.PI) * 0.16;
      for (const node of nodes) {
        node.scale.set(pulse);
        node.alpha = 1;
      }
    });
  }

  async function animateRemoval(cascade: PlaybackCascade, generation: number, scale: number) {
    const nodes = cascade.removedCells
      .map((position) => symbolNodes.get(positionKey(position)))
      .filter((node): node is Container => Boolean(node));

    await tween(210 * scale, generation, (progress) => {
      const eased = easingOutCubic(progress);
      for (const node of nodes) {
        node.alpha = 1 - eased;
        node.scale.set(Math.max(0.05, 1 - eased * 0.72));
      }
    });

    if (generation !== playbackGeneration) return;
    renderBoard(cascade.boardAfterRemoval);
  }

  function buildGravityMoves(
    boardAfterRemoval: Board,
    boardAfterRefill: Board,
    gravity: GravityDirection
  ): MoveSpec[] {
    const metrics = layout();
    const moves: MoveSpec[] = [];

    for (let col = 0; col < BOARD_SIZE; col += 1) {
      const survivorRows: number[] = [];
      for (let row = 0; row < BOARD_SIZE; row += 1) {
        if (boardAfterRemoval[row]?.[col]) survivorRows.push(row);
      }

      const survivorCount = survivorRows.length;
      const targetRows = survivorRows.map((_, index) =>
        gravity === 'down' ? BOARD_SIZE - survivorCount + index : index
      );

      survivorRows.forEach((sourceRow, index) => {
        const targetRow = targetRows[index];
        if (targetRow === undefined) return;
        const symbol = boardAfterRemoval[sourceRow]?.[col];
        if (!symbol) return;
        const expected = boardAfterRefill[targetRow]?.[col];
        if (expected !== symbol) {
          throw new Error(
            `Gravity playback mismatch at col ${col}: survivor ${symbol} cannot land on ${String(expected)}`
          );
        }

        const node = symbolNodes.get(positionKey({ row: sourceRow, col }));
        if (!node) throw new Error(`Missing visual survivor at ${sourceRow}:${col}`);
        const target = cellCenter(targetRow, col, metrics);
        moves.push({ node, fromX: node.x, fromY: node.y, toX: target.x, toY: target.y });
      });

      const spawnRows = gravity === 'down'
        ? Array.from({ length: BOARD_SIZE - survivorCount }, (_, index) => index)
        : Array.from({ length: BOARD_SIZE - survivorCount }, (_, index) => survivorCount + index);

      spawnRows.forEach((targetRow, index) => {
        const symbol = boardAfterRefill[targetRow]?.[col];
        if (!symbol) return;
        const node = createSymbolNode(symbol, targetRow, col, metrics);
        const target = cellCenter(targetRow, col, metrics);
        const distanceIndex = gravity === 'down' ? spawnRows.length - index : index + 1;
        const startY = gravity === 'down'
          ? metrics.offsetY - metrics.cell * (distanceIndex - 0.25)
          : metrics.offsetY + metrics.gridSize + metrics.cell * (distanceIndex - 0.25);

        node.x = target.x;
        node.y = startY;
        app?.stage.addChild(node);
        moves.push({ node, fromX: node.x, fromY: node.y, toX: target.x, toY: target.y });
      });
    }

    return moves;
  }

  async function animateGravity(cascade: PlaybackCascade, generation: number, scale: number) {
    renderBoard(cascade.boardAfterRemoval);
    const moves = buildGravityMoves(cascade.boardAfterRemoval, cascade.boardAfterRefill, cascade.gravity);

    await tween(390 * scale, generation, (progress) => {
      const eased = easingOutCubic(progress);
      for (const move of moves) {
        move.node.x = move.fromX + (move.toX - move.fromX) * eased;
        move.node.y = move.fromY + (move.toY - move.fromY) * eased;
      }
    });

    if (generation !== playbackGeneration) return;
    renderBoard(cascade.boardAfterRefill);
  }

  async function pause(duration: number, generation: number) {
    await tween(duration, generation, () => undefined);
  }

  export function showBoard(board: Board): void {
    playbackGeneration += 1;
    playing = false;
    renderBoard(board);
  }

  export function cancelPlayback(): void {
    playbackGeneration += 1;
    playing = false;
    if (currentBoard) renderBoard(currentBoard);
  }

  export async function playSequence(
    sequence: PlaybackSequence,
    options: PlaybackOptions = {}
  ): Promise<void> {
    if (!app) throw new Error('Board renderer is not ready');
    assertPlaybackSequence(sequence);

    const generation = ++playbackGeneration;
    const motionScale = Math.max(0, options.motionScale ?? 1);
    playing = true;

    try {
      renderBoard(sequence.initialBoard);
      await pause(100 * motionScale, generation);

      for (const cascade of sequence.cascades) {
        if (generation !== playbackGeneration) return;
        renderBoard(cascade.boardBefore);
        await options.onPhase?.('match', cascade);
        if (generation !== playbackGeneration) return;
        await animateHighlight(cascade, generation, motionScale);
        if (generation !== playbackGeneration) return;
        await options.onPhase?.('explosion', cascade);
        if (generation !== playbackGeneration) return;
        await animateRemoval(cascade, generation, motionScale);
        if (generation !== playbackGeneration) return;
        await options.onPhase?.('cascade', cascade);
        if (generation !== playbackGeneration) return;
        await animateGravity(cascade, generation, motionScale);
        if (generation !== playbackGeneration) return;
        await options.onCascadeComplete?.(cascade);
        if (generation !== playbackGeneration) return;
        await pause(90 * motionScale, generation);
      }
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
    };

    void boot();

    return () => {
      cancelled = true;
      disposed = true;
      playbackGeneration += 1;
      resizeObserver?.disconnect();
      resizeObserver = null;
      app?.destroy({ removeView: true }, { children: true });
      app = null;
    };
  });
</script>

<div class="board-stage" bind:this={host}></div>

<style>
  .board-stage {
    width: 100%;
    height: 100%;
    min-height: 0;
    overflow: hidden;
  }

  .board-stage :global(canvas) {
    display: block;
    width: 100%;
    height: 100%;
  }
</style>
