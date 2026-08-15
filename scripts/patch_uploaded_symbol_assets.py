from pathlib import Path

path = Path('frontend/src/lib/BoardStage.svelte')
text = path.read_text(encoding='utf-8')

old_import = "  import { createChaosSymbol } from './symbolArt';\n"
if old_import not in text:
    raise SystemExit('Expected createChaosSymbol import not found')
text = text.replace(old_import, '')

old_block = """  const UPLOADED_SYMBOL_SHEET = '/assets/symbols/uploaded-symbols-10.webp';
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
"""
new_block = """  const UPLOADED_SYMBOL_SHEET = '/assets/symbols/uploaded-symbols-12.webp';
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
if old_block not in text:
    raise SystemExit('Expected 10-symbol frame mapping not found')
text = text.replace(old_block, new_block)

text = text.replace('  let symbolTextureRadius = -1;\n', '')
text = text.replace('    symbolTextureRadius = -1;\n', '')

old_getters = """  function getUploadedSymbolTexture(symbol: SymbolId): Texture | null {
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
"""
new_getters = """  function getUploadedSymbolTexture(symbol: SymbolId): Texture {
    if (!uploadedSheetTexture) throw new Error('Uploaded symbol artwork is not loaded');
    const frame = UPLOADED_SYMBOL_FRAMES[symbol];
    const source = uploadedSheetTexture.source;
    return new Texture({
      source,
      frame: new Rectangle(frame.col * 96, frame.row * 96, 96, 96)
    });
  }

  function getSymbolTexture(symbol: SymbolId): Texture {
    const cached = symbolTextureCache.get(symbol);
    if (cached) return cached;
    const uploaded = getUploadedSymbolTexture(symbol);
    symbolTextureCache.set(symbol, uploaded);
    return uploaded;
  }
"""
if old_getters not in text:
    raise SystemExit('Expected fallback texture implementation not found')
text = text.replace(old_getters, new_getters)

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
    raise SystemExit('Expected createSymbolNode implementation not found')
text = text.replace(old_node, new_node)

path.write_text(text, encoding='utf-8')
