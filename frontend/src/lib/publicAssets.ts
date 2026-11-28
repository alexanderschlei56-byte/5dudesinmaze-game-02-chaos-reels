const assetBase = new URL(`${import.meta.env.BASE_URL}assets/`, document.baseURI);

export const PUBLIC_ASSETS = {
  background: new URL('backgrounds/chaos-world.webp', assetBase).href,
  board: new URL('board/chaos-board.webp', assetBase).href,
  symbolSheet: new URL('symbols/uploaded-symbols-12.webp?v=584068bd', assetBase).href,
  scatter: new URL('symbols/scatter-symbol.webp', assetBase).href,
  hitPanelFrame: new URL('ui/hit-panel-frame.webp?v=20260818-212917', assetBase).href
} as const;
