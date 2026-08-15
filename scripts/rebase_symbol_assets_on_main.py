from pathlib import Path
import subprocess

path = Path('frontend/src/lib/BoardStage.svelte')
text = subprocess.check_output(
    ['git', 'show', 'origin/main:frontend/src/lib/BoardStage.svelte'],
    text=True,
    encoding='utf-8'
)

text = text.replace(
    "  import { Application, Container, Graphics, Rectangle, Sprite, type Texture } from 'pixi.js';\n",
    "  import { Application, Assets, Container, Graphics, Rectangle, Sprite, Texture } from 'pixi.js';\n"
)
text = text.replace("  import { createChaosSymbol } from './symbolArt';\n", '')

anchor = "  const GOLD = 0xffd66b;\n"
asset_constants = """  const GOLD = 0xffd66b;
  const UPLOADED_SYMBOL_SHEET = '/assets/symbols/uploaded-symbols-12.webp';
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
"""
if anchor not in text:
    raise SystemExit('GOLD anchor not found')
text = text.replace(anchor, asset_constants, 1)

text = text.replace(
    '  let symbolTextureRadius = -1;\n',
    '  let uploadedSheetTexture: Texture | null = null;\n',
    1
)
text = text.replace('    symbolTextureRadius = -1;\n', '', 1)

old_getter = """  function getSymbolTexture(symbol: SymbolId, radius: number): Texture {
    if (!app) throw new Error('Board renderer is not ready');

    const radiusKey = Math.max(1, Math.round(radius));
    if (symbolTextureRadius !== radiusKey) {
      destroySymbolTextures();
      symbolTextureRadius = radiusKey;
    }

    const cached = symbolTextureCache.get(symbol);
    if (cached) return cached;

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
"""
new_getter = """  function getUploadedSymbolTexture(symbol: SymbolId): Texture {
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
"""
if old_getter not in text:
    raise SystemExit('Main symbol texture getter not found')
text = text.replace(old_getter, new_getter, 1)

old_node = """  function createSymbolNode(symbol: SymbolId, row: number, col: number, metrics = layout()): Container {
    const radius = metrics.cell * 0.43;
    const center = cellCenter(row, col, metrics);
    const node = new Container();
    const sprite = new Sprite(getSymbolTexture(symbol, radius));
"""
new_node = """  function createSymbolNode(symbol: SymbolId, row: number, col: number, metrics = layout()): Container {
    const center = cellCenter(row, col, metrics);
    const node = new Container();
    const sprite = new Sprite(getSymbolTexture(symbol));
"""
if old_node not in text:
    raise SystemExit('Main createSymbolNode block not found')
text = text.replace(old_node, new_node, 1)

boot_anchor = """      if (cancelled) {
        instance.destroy({ removeView: true }, { children: true });
        return;
      }

      app = instance;
"""
boot_replacement = """      if (cancelled) {
        instance.destroy({ removeView: true }, { children: true });
        return;
      }

      uploadedSheetTexture = await Assets.load<Texture>(UPLOADED_SYMBOL_SHEET);
      if (cancelled) {
        instance.destroy({ removeView: true }, { children: true });
        return;
      }

      app = instance;
"""
if boot_anchor not in text:
    raise SystemExit('Main boot anchor not found')
text = text.replace(boot_anchor, boot_replacement, 1)

cleanup_anchor = """      destroySymbolTextures();
      destroyBoardTexture();
      app?.destroy({ removeView: true }, { children: true });
"""
cleanup_replacement = """      destroySymbolTextures();
      destroyBoardTexture();
      uploadedSheetTexture = null;
      app?.destroy({ removeView: true }, { children: true });
"""
if cleanup_anchor not in text:
    raise SystemExit('Main cleanup anchor not found')
text = text.replace(cleanup_anchor, cleanup_replacement, 1)

path.write_text(text, encoding='utf-8')
