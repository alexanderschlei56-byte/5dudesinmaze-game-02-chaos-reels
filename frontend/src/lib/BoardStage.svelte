<script lang="ts">
  import { Application, Container, Graphics } from 'pixi.js';
  import { onMount } from 'svelte';

  let host: HTMLDivElement;
  let app: Application | null = null;
  let resizeObserver: ResizeObserver | null = null;

  const boardSize = 7;
  const palette = [0x3dd6d0, 0x7c5cff, 0xff4fd8, 0xffb938, 0x55d37a, 0x4d8dff, 0xf45b69, 0xc7f464];

  function clearStage() {
    if (!app) return;
    for (const child of app.stage.removeChildren()) {
      child.destroy({ children: true });
    }
  }

  function drawBoard(width: number, height: number) {
    if (!app) return;
    clearStage();

    const board = new Container();
    const size = Math.max(1, Math.min(width, height));
    const gap = Math.max(2, Math.floor(size * 0.007));
    const cell = Math.floor((size - gap * (boardSize - 1)) / boardSize);
    const rendered = cell * boardSize + gap * (boardSize - 1);

    board.x = Math.floor((width - rendered) / 2);
    board.y = Math.floor((height - rendered) / 2);

    for (let row = 0; row < boardSize; row += 1) {
      for (let col = 0; col < boardSize; col += 1) {
        const index = row * boardSize + col;
        const x = col * (cell + gap);
        const y = row * (cell + gap);

        const tile = new Graphics();
        tile.roundRect(x, y, cell, cell, Math.max(5, cell * 0.12));
        tile.fill({ color: 0x151a2a, alpha: 0.96 });
        tile.stroke({ color: 0x2a3658, width: Math.max(1, cell * 0.025), alpha: 0.85 });

        const core = new Graphics();
        const inset = cell * 0.2;
        core.circle(x + cell / 2, y + cell / 2, Math.max(4, cell / 2 - inset));
        core.fill({ color: palette[index % palette.length], alpha: 0.85 });
        core.stroke({ color: 0xffffff, width: Math.max(1, cell * 0.018), alpha: 0.16 });

        board.addChild(tile, core);
      }
    }

    app.stage.addChild(board);
    app.render();
  }

  onMount(() => {
    let cancelled = false;

    const boot = async () => {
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
      host.appendChild(instance.canvas);
      instance.canvas.setAttribute('aria-label', 'CHAOS REELS 7 by 7 game board');
      instance.canvas.setAttribute('role', 'img');

      const resize = () => {
        if (!app) return;
        const rect = host.getBoundingClientRect();
        const width = Math.max(1, Math.floor(rect.width));
        const height = Math.max(1, Math.floor(rect.height));
        app.renderer.resize(width, height);
        drawBoard(width, height);
      };

      resizeObserver = new ResizeObserver(resize);
      resizeObserver.observe(host);
      resize();
    };

    void boot();

    return () => {
      cancelled = true;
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
