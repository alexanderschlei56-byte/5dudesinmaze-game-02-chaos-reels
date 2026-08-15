import { Assets, Rectangle, Texture } from 'pixi.js';
import type { SymbolId } from './outcome';

export const SYMBOL_ATLAS_URL = '/assets/chaos-reels/symbols.webp';
const CELL = 72;

const SYMBOL_INDEX: Record<SymbolId, number> = {
  plasma: 0,
  orb: 1,
  crystal: 2,
  core: 3,
  diamond: 4,
  crown: 5,
  lightning: 6,
  comet: 7,
  wild: 8,
  bomb: 9,
  chaos: 10,
  multiplier: 11
};

export async function loadSymbolTextures(): Promise<ReadonlyMap<SymbolId, Texture>> {
  const atlas = await Assets.load<Texture>(SYMBOL_ATLAS_URL);
  const result = new Map<SymbolId, Texture>();

  for (const [symbol, index] of Object.entries(SYMBOL_INDEX) as Array<[SymbolId, number]>) {
    result.set(symbol, new Texture({
      source: atlas.source,
      frame: new Rectangle((index % 4) * CELL, Math.floor(index / 4) * CELL, CELL, CELL),
      label: `chaos-reels-${symbol}`
    }));
  }

  return result;
}
