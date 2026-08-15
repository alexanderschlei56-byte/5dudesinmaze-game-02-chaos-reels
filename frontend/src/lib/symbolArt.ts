import { Container, Graphics } from 'pixi.js';
import type { SymbolId } from './outcome';

const INK = 0x1a0d24;
const PLASMA_GREEN = 0x7cff3b;
const TOXIC_GREEN = 0x48ff72;
const PLASMA_PURPLE = 0xb14cff;
const DEEP_PURPLE = 0x5a2396;
const ELECTRIC_BLUE = 0x47c8ff;
const CRYSTAL_BLUE = 0x6aa9ff;
const REACTOR_ORANGE = 0xff7a2f;
const REACTOR_YELLOW = 0xffc84a;
const GOLD = 0xffd66b;
const OFF_WHITE = 0xfff7df;

function outlineWidth(radius: number): number {
  return Math.max(1.5, radius * 0.105);
}

function addGlow(root: Container, radius: number, color: number, alpha = 0.2): void {
  const glow = new Graphics();
  glow.circle(0, 0, radius * 1.08).fill({ color, alpha: alpha * 0.45 });
  glow.circle(0, 0, radius * 0.9).fill({ color, alpha: alpha * 0.34 });
  root.addChild(glow);
}

function addSpark(root: Container, x: number, y: number, size: number, color = OFF_WHITE): void {
  const spark = new Graphics();
  spark.roundRect(-size * 0.08, -size * 0.48, size * 0.16, size * 0.96, size * 0.08).fill({ color, alpha: 0.95 });
  spark.roundRect(-size * 0.48, -size * 0.08, size * 0.96, size * 0.16, size * 0.08).fill({ color, alpha: 0.95 });
  spark.x = x;
  spark.y = y;
  root.addChild(spark);
}

function starPoints(outer: number, inner: number, count = 5): number[] {
  const points: number[] = [];
  for (let i = 0; i < count * 2; i += 1) {
    const radius = i % 2 === 0 ? outer : inner;
    const angle = -Math.PI / 2 + (Math.PI * i) / count;
    points.push(Math.cos(angle) * radius, Math.sin(angle) * radius);
  }
  return points;
}

function drawPlasma(root: Container, r: number): void {
  addGlow(root, r, PLASMA_GREEN, 0.34);
  const body = new Graphics();
  body.circle(-r * 0.14, r * 0.08, r * 0.61).fill({ color: PLASMA_GREEN }).stroke({ color: INK, width: outlineWidth(r) });
  body.circle(r * 0.33, -r * 0.12, r * 0.35).fill({ color: TOXIC_GREEN }).stroke({ color: INK, width: outlineWidth(r) * 0.72 });
  body.circle(-r * 0.35, -r * 0.3, r * 0.27).fill({ color: 0xb9ff65 }).stroke({ color: INK, width: outlineWidth(r) * 0.62 });
  root.addChild(body);
  const shade = new Graphics();
  shade.ellipse(-r * 0.18, r * 0.22, r * 0.38, r * 0.22).fill({ color: 0x259653, alpha: 0.55 });
  shade.ellipse(-r * 0.18, -r * 0.22, r * 0.24, r * 0.12).fill({ color: OFF_WHITE, alpha: 0.58 });
  root.addChild(shade);
}

function drawOrb(root: Container, r: number): void {
  addGlow(root, r, PLASMA_PURPLE, 0.35);
  const ring = new Graphics();
  ring.circle(0, 0, r * 0.75).fill({ color: DEEP_PURPLE }).stroke({ color: INK, width: outlineWidth(r) });
  ring.circle(0, 0, r * 0.55).fill({ color: PLASMA_PURPLE }).stroke({ color: 0x7d38bd, width: outlineWidth(r) * 0.42 });
  ring.circle(-r * 0.12, -r * 0.12, r * 0.3).fill({ color: 0xd38cff, alpha: 0.9 });
  ring.circle(-r * 0.23, -r * 0.27, r * 0.12).fill({ color: OFF_WHITE, alpha: 0.72 });
  root.addChild(ring);
  addSpark(root, r * 0.58, -r * 0.45, r * 0.28, 0xd9b6ff);
}

function drawCrystal(root: Container, r: number): void {
  addGlow(root, r, ELECTRIC_BLUE, 0.26);
  const back = new Graphics();
  back.poly([-r * 0.72, r * 0.48, -r * 0.33, -r * 0.54, 0, r * 0.52]).fill({ color: 0x376bd6 }).stroke({ color: INK, width: outlineWidth(r) });
  back.poly([r * 0.06, r * 0.5, r * 0.34, -r * 0.7, r * 0.7, r * 0.42]).fill({ color: ELECTRIC_BLUE }).stroke({ color: INK, width: outlineWidth(r) });
  back.poly([-r * 0.28, r * 0.46, r * 0.04, -r * 0.82, r * 0.33, r * 0.48]).fill({ color: CRYSTAL_BLUE }).stroke({ color: INK, width: outlineWidth(r) });
  root.addChild(back);
  const facet = new Graphics();
  facet.poly([-r * 0.05, -r * 0.6, r * 0.04, r * 0.24, r * 0.18, -r * 0.34]).fill({ color: OFF_WHITE, alpha: 0.52 });
  root.addChild(facet);
}

function drawCore(root: Container, r: number): void {
  addGlow(root, r, REACTOR_ORANGE, 0.35);
  const shell = new Graphics();
  shell.circle(0, 0, r * 0.78).fill({ color: 0x78351d }).stroke({ color: INK, width: outlineWidth(r) });
  shell.circle(0, 0, r * 0.58).fill({ color: REACTOR_ORANGE }).stroke({ color: GOLD, width: outlineWidth(r) * 0.55 });
  shell.circle(0, 0, r * 0.28).fill({ color: REACTOR_YELLOW }).stroke({ color: INK, width: outlineWidth(r) * 0.45 });
  shell.circle(-r * 0.08, -r * 0.09, r * 0.11).fill({ color: OFF_WHITE, alpha: 0.76 });
  root.addChild(shell);
  for (let i = 0; i < 4; i += 1) {
    const bolt = new Graphics();
    bolt.roundRect(-r * 0.08, -r * 0.91, r * 0.16, r * 0.25, r * 0.05).fill({ color: 0x4b4553 }).stroke({ color: INK, width: outlineWidth(r) * 0.45 });
    bolt.rotation = (Math.PI / 2) * i;
    root.addChild(bolt);
  }
}

function drawDiamond(root: Container, r: number): void {
  addGlow(root, r, ELECTRIC_BLUE, 0.23);
  const gem = new Graphics();
  gem.poly([0, -r * 0.82, r * 0.72, -r * 0.13, r * 0.48, r * 0.66, 0, r * 0.86, -r * 0.48, r * 0.66, -r * 0.72, -r * 0.13])
    .fill({ color: 0x43a8ff }).stroke({ color: INK, width: outlineWidth(r) });
  gem.poly([0, -r * 0.72, r * 0.23, -r * 0.08, 0, r * 0.7, -r * 0.23, -r * 0.08]).fill({ color: 0x9de5ff, alpha: 0.72 });
  gem.poly([-r * 0.64, -r * 0.1, -r * 0.21, -r * 0.08, 0, r * 0.71, -r * 0.45, r * 0.58]).fill({ color: 0x2767c7, alpha: 0.58 });
  root.addChild(gem);
}

function drawCrown(root: Container, r: number): void {
  addGlow(root, r, GOLD, 0.26);
  const crown = new Graphics();
  crown.poly([-r * 0.74, r * 0.48, -r * 0.62, -r * 0.4, -r * 0.22, -r * 0.02, 0, -r * 0.72, r * 0.24, -r * 0.03, r * 0.66, -r * 0.42, r * 0.74, r * 0.48])
    .fill({ color: GOLD }).stroke({ color: INK, width: outlineWidth(r) });
  crown.roundRect(-r * 0.68, r * 0.34, r * 1.36, r * 0.28, r * 0.08).fill({ color: REACTOR_YELLOW }).stroke({ color: INK, width: outlineWidth(r) * 0.65 });
  crown.circle(-r * 0.37, r * 0.43, r * 0.09).fill({ color: PLASMA_PURPLE });
  crown.circle(0, r * 0.43, r * 0.11).fill({ color: ELECTRIC_BLUE });
  crown.circle(r * 0.37, r * 0.43, r * 0.09).fill({ color: PLASMA_PURPLE });
  root.addChild(crown);
}

function drawLightning(root: Container, r: number): void {
  addGlow(root, r, REACTOR_YELLOW, 0.32);
  const bolt = new Graphics();
  bolt.poly([-r * 0.08, -r * 0.88, r * 0.55, -r * 0.15, r * 0.18, -r * 0.1, r * 0.38, r * 0.82, -r * 0.55, r * 0.03, -r * 0.13, r * 0.02])
    .fill({ color: GOLD }).stroke({ color: INK, width: outlineWidth(r) });
  root.addChild(bolt);
  addSpark(root, r * 0.56, -r * 0.52, r * 0.24, ELECTRIC_BLUE);
  addSpark(root, -r * 0.56, r * 0.45, r * 0.2, PLASMA_PURPLE);
}

function drawComet(root: Container, r: number): void {
  addGlow(root, r, PLASMA_PURPLE, 0.27);
  const tail = new Graphics();
  tail.poly([-r * 0.78, r * 0.48, -r * 0.5, -r * 0.12, r * 0.1, -r * 0.24, -r * 0.12, r * 0.47]).fill({ color: DEEP_PURPLE }).stroke({ color: INK, width: outlineWidth(r) * 0.7 });
  tail.poly([-r * 0.63, r * 0.28, -r * 0.37, -r * 0.02, r * 0.06, -r * 0.14, -r * 0.1, r * 0.28]).fill({ color: PLASMA_PURPLE });
  root.addChild(tail);
  const head = new Graphics();
  head.circle(r * 0.28, -r * 0.14, r * 0.5).fill({ color: PLASMA_PURPLE }).stroke({ color: INK, width: outlineWidth(r) });
  head.circle(r * 0.16, -r * 0.28, r * 0.18).fill({ color: OFF_WHITE, alpha: 0.58 });
  root.addChild(head);
}

function drawWild(root: Container, r: number): void {
  addGlow(root, r, PLASMA_PURPLE, 0.38);
  const outer = new Graphics();
  outer.poly(starPoints(r * 0.85, r * 0.39)).fill({ color: GOLD }).stroke({ color: INK, width: outlineWidth(r) });
  root.addChild(outer);
  const inner = new Graphics();
  inner.poly(starPoints(r * 0.58, r * 0.25)).fill({ color: PLASMA_PURPLE }).stroke({ color: 0x6f2ba2, width: outlineWidth(r) * 0.42 });
  root.addChild(inner);
  addSpark(root, r * 0.48, -r * 0.48, r * 0.23, OFF_WHITE);
}

function drawBomb(root: Container, r: number): void {
  addGlow(root, r, PLASMA_PURPLE, 0.24);
  const bomb = new Graphics();
  bomb.circle(-r * 0.04, r * 0.08, r * 0.63).fill({ color: 0x19171e }).stroke({ color: INK, width: outlineWidth(r) });
  bomb.ellipse(-r * 0.22, -r * 0.18, r * 0.23, r * 0.12).fill({ color: 0x66606f, alpha: 0.52 });
  root.addChild(bomb);
  const fuse = new Graphics();
  fuse.roundRect(r * 0.24, -r * 0.79, r * 0.2, r * 0.36, r * 0.06).fill({ color: GOLD }).stroke({ color: INK, width: outlineWidth(r) * 0.55 });
  fuse.rotation = 0.35;
  root.addChild(fuse);
  addSpark(root, r * 0.56, -r * 0.63, r * 0.29, REACTOR_ORANGE);
  const skull = new Graphics();
  skull.circle(-r * 0.18, r * 0.07, r * 0.12).fill({ color: OFF_WHITE });
  skull.circle(r * 0.16, r * 0.07, r * 0.12).fill({ color: OFF_WHITE });
  skull.roundRect(-r * 0.2, r * 0.24, r * 0.38, r * 0.18, r * 0.05).fill({ color: OFF_WHITE });
  skull.circle(-r * 0.17, r * 0.08, r * 0.055).fill({ color: INK });
  skull.circle(r * 0.15, r * 0.08, r * 0.055).fill({ color: INK });
  root.addChild(skull);
}

function drawChaos(root: Container, r: number): void {
  addGlow(root, r, PLASMA_PURPLE, 0.4);
  const brokenRing = new Graphics();
  brokenRing.circle(0, 0, r * 0.76).stroke({ color: 0x625569, width: outlineWidth(r) * 1.25, alpha: 0.95 });
  brokenRing.roundRect(-r * 0.1, -r * 0.9, r * 0.25, r * 0.28, r * 0.06).fill({ color: INK });
  brokenRing.roundRect(r * 0.5, r * 0.44, r * 0.3, r * 0.25, r * 0.06).fill({ color: INK });
  root.addChild(brokenRing);
  const vortex = new Graphics();
  vortex.ellipse(0, 0, r * 0.59, r * 0.3).stroke({ color: PLASMA_PURPLE, width: outlineWidth(r) * 0.9, alpha: 0.96 });
  vortex.ellipse(0, 0, r * 0.42, r * 0.2).stroke({ color: 0xd18cff, width: outlineWidth(r) * 0.62, alpha: 0.9 });
  vortex.ellipse(0, 0, r * 0.25, r * 0.11).fill({ color: 0x120719 }).stroke({ color: OFF_WHITE, width: outlineWidth(r) * 0.34, alpha: 0.8 });
  vortex.rotation = -0.45;
  root.addChild(vortex);
  addSpark(root, -r * 0.55, -r * 0.37, r * 0.18, TOXIC_GREEN);
}

function drawMultiplier(root: Container, r: number): void {
  addGlow(root, r, REACTOR_ORANGE, 0.38);
  const flame = new Graphics();
  flame.poly([-r * 0.76, r * 0.38, -r * 0.55, -r * 0.15, -r * 0.34, r * 0.03, -r * 0.08, -r * 0.68, r * 0.12, -r * 0.12, r * 0.43, -r * 0.48, r * 0.39, r * 0.12, r * 0.75, r * 0.37, r * 0.25, r * 0.72, -r * 0.22, r * 0.6])
    .fill({ color: REACTOR_ORANGE }).stroke({ color: INK, width: outlineWidth(r) * 0.78 });
  root.addChild(flame);

  const x = new Container();
  for (const rotation of [Math.PI / 4, -Math.PI / 4]) {
    const bar = new Graphics();
    bar.roundRect(-r * 0.09, -r * 0.46, r * 0.18, r * 0.92, r * 0.06).fill({ color: GOLD }).stroke({ color: INK, width: outlineWidth(r) * 0.56 });
    bar.rotation = rotation;
    x.addChild(bar);
  }
  x.x = -r * 0.2;
  root.addChild(x);

  const two = new Container();
  const top = new Graphics();
  top.roundRect(-r * 0.02, -r * 0.38, r * 0.42, r * 0.13, r * 0.05).fill({ color: GOLD }).stroke({ color: INK, width: outlineWidth(r) * 0.5 });
  const diag = new Graphics();
  diag.roundRect(-r * 0.02, -r * 0.07, r * 0.43, r * 0.13, r * 0.05).fill({ color: GOLD }).stroke({ color: INK, width: outlineWidth(r) * 0.5 });
  diag.rotation = -0.62;
  const bottom = new Graphics();
  bottom.roundRect(-r * 0.03, r * 0.26, r * 0.45, r * 0.13, r * 0.05).fill({ color: GOLD }).stroke({ color: INK, width: outlineWidth(r) * 0.5 });
  two.addChild(top, diag, bottom);
  two.x = r * 0.23;
  root.addChild(two);

  addSpark(root, r * 0.62, -r * 0.5, r * 0.2, PLASMA_PURPLE);
}

export function createChaosSymbol(symbol: SymbolId, radius: number): Container {
  const root = new Container();

  switch (symbol) {
    case 'plasma': drawPlasma(root, radius); break;
    case 'orb': drawOrb(root, radius); break;
    case 'crystal': drawCrystal(root, radius); break;
    case 'core': drawCore(root, radius); break;
    case 'diamond': drawDiamond(root, radius); break;
    case 'crown': drawCrown(root, radius); break;
    case 'lightning': drawLightning(root, radius); break;
    case 'comet': drawComet(root, radius); break;
    case 'wild': drawWild(root, radius); break;
    case 'bomb': drawBomb(root, radius); break;
    case 'chaos': drawChaos(root, radius); break;
    case 'multiplier': drawMultiplier(root, radius); break;
  }

  return root;
}
