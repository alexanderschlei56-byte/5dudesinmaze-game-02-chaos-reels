import { Container, Graphics } from 'pixi.js';
import type { SymbolId } from './outcome';

const INK = 0x180c22;
const SHADOW = 0x07070c;
const METAL = 0x65596f;
const METAL_DARK = 0x33283b;
const PLASMA_GREEN = 0x7cff3b;
const TOXIC_GREEN = 0x48ff72;
const ACID_YELLOW = 0xcaff5d;
const PLASMA_PURPLE = 0xb14cff;
const DEEP_PURPLE = 0x57208f;
const ELECTRIC_BLUE = 0x47c8ff;
const CRYSTAL_BLUE = 0x6aa9ff;
const REACTOR_ORANGE = 0xff7a2f;
const REACTOR_YELLOW = 0xffc84a;
const GOLD = 0xffd66b;
const OFF_WHITE = 0xfff7df;

function outlineWidth(radius: number): number {
  return Math.max(1.7, radius * 0.115);
}

function addGlow(root: Container, radius: number, color: number, alpha = 0.24): void {
  const glow = new Graphics();
  glow.ellipse(-radius * 0.08, radius * 0.05, radius * 1.03, radius * 0.83).fill({ color, alpha: alpha * 0.34 });
  glow.ellipse(radius * 0.2, -radius * 0.14, radius * 0.64, radius * 0.5).fill({ color, alpha: alpha * 0.25 });
  root.addChild(glow);
}

function addSpark(root: Container, x: number, y: number, size: number, color = OFF_WHITE, rotation = 0): void {
  const spark = new Graphics();
  spark.roundRect(-size * 0.075, -size * 0.5, size * 0.15, size, size * 0.07).fill({ color, alpha: 0.96 });
  spark.roundRect(-size * 0.5, -size * 0.075, size, size * 0.15, size * 0.07).fill({ color, alpha: 0.96 });
  spark.x = x;
  spark.y = y;
  spark.rotation = rotation;
  root.addChild(spark);
}

function addRivet(root: Container, x: number, y: number, radius: number, color = METAL): void {
  const rivet = new Graphics();
  rivet.circle(0, 0, radius).fill({ color }).stroke({ color: INK, width: Math.max(1, radius * 0.55) });
  rivet.circle(-radius * 0.22, -radius * 0.25, radius * 0.22).fill({ color: OFF_WHITE, alpha: 0.55 });
  rivet.x = x;
  rivet.y = y;
  root.addChild(rivet);
}

function starPoints(outer: number, inner: number, count = 5, rotation = -Math.PI / 2): number[] {
  const points: number[] = [];
  for (let i = 0; i < count * 2; i += 1) {
    const radius = i % 2 === 0 ? outer : inner;
    const angle = rotation + (Math.PI * i) / count;
    points.push(Math.cos(angle) * radius, Math.sin(angle) * radius);
  }
  return points;
}

function drawPlasma(root: Container, r: number): void {
  addGlow(root, r, PLASMA_GREEN, 0.42);

  const shadow = new Graphics();
  shadow.poly([
    -r * 0.68, r * 0.12, -r * 0.55, -r * 0.43, -r * 0.16, -r * 0.72,
    r * 0.24, -r * 0.58, r * 0.66, -r * 0.28, r * 0.72, r * 0.18,
    r * 0.43, r * 0.6, -r * 0.08, r * 0.76, -r * 0.53, r * 0.54
  ]).fill({ color: SHADOW, alpha: 0.78 });
  shadow.x = r * 0.08;
  shadow.y = r * 0.09;
  root.addChild(shadow);

  const blob = new Graphics();
  blob.poly([
    -r * 0.72, r * 0.03, -r * 0.58, -r * 0.46, -r * 0.22, -r * 0.72,
    r * 0.17, -r * 0.64, r * 0.58, -r * 0.35, r * 0.72, r * 0.03,
    r * 0.55, r * 0.45, r * 0.18, r * 0.68, -r * 0.25, r * 0.67, -r * 0.6, r * 0.42
  ]).fill({ color: PLASMA_GREEN }).stroke({ color: INK, width: outlineWidth(r) });
  root.addChild(blob);

  const inner = new Graphics();
  inner.ellipse(-r * 0.08, r * 0.1, r * 0.48, r * 0.35).fill({ color: TOXIC_GREEN, alpha: 0.74 });
  inner.ellipse(-r * 0.23, -r * 0.28, r * 0.23, r * 0.13).fill({ color: OFF_WHITE, alpha: 0.62 });
  inner.circle(r * 0.33, -r * 0.28, r * 0.1).fill({ color: ACID_YELLOW });
  inner.circle(-r * 0.41, r * 0.28, r * 0.085).fill({ color: 0x22934e });
  root.addChild(inner);

  const drip = new Graphics();
  drip.poly([-r * 0.45, r * 0.48, -r * 0.28, r * 0.46, -r * 0.35, r * 0.92]).fill({ color: PLASMA_GREEN }).stroke({ color: INK, width: outlineWidth(r) * 0.6 });
  root.addChild(drip);
  addSpark(root, r * 0.58, -r * 0.48, r * 0.2, OFF_WHITE, 0.2);
}

function drawOrb(root: Container, r: number): void {
  addGlow(root, r, PLASMA_PURPLE, 0.46);

  const shell = new Graphics();
  shell.circle(0, 0, r * 0.71).fill({ color: 0x35134f }).stroke({ color: INK, width: outlineWidth(r) });
  shell.circle(0, 0, r * 0.56).fill({ color: PLASMA_PURPLE }).stroke({ color: 0xd38cff, width: outlineWidth(r) * 0.35, alpha: 0.7 });
  shell.ellipse(-r * 0.14, -r * 0.17, r * 0.28, r * 0.18).fill({ color: OFF_WHITE, alpha: 0.72 });
  shell.circle(r * 0.18, r * 0.2, r * 0.12).fill({ color: 0x7b30bc, alpha: 0.74 });
  root.addChild(shell);

  const orbit = new Graphics();
  orbit.ellipse(0, 0, r * 0.92, r * 0.28).stroke({ color: ELECTRIC_BLUE, width: outlineWidth(r) * 0.45, alpha: 0.9 });
  orbit.rotation = -0.42;
  root.addChild(orbit);

  const clamp = new Graphics();
  clamp.roundRect(-r * 0.12, -r * 0.88, r * 0.24, r * 0.27, r * 0.06).fill({ color: METAL }).stroke({ color: INK, width: outlineWidth(r) * 0.5 });
  clamp.rotation = 0.18;
  root.addChild(clamp);
  addRivet(root, -r * 0.68, r * 0.34, r * 0.085, GOLD);
  addSpark(root, r * 0.61, -r * 0.55, r * 0.22, 0xe6c6ff, -0.25);
}

function drawCrystal(root: Container, r: number): void {
  addGlow(root, r, ELECTRIC_BLUE, 0.34);

  const shards = new Graphics();
  shards.poly([-r * 0.82, r * 0.52, -r * 0.6, -r * 0.2, -r * 0.28, -r * 0.62, -r * 0.11, r * 0.58])
    .fill({ color: 0x376bd6 }).stroke({ color: INK, width: outlineWidth(r) });
  shards.poly([-r * 0.22, r * 0.58, -r * 0.05, -r * 0.87, r * 0.29, -r * 0.42, r * 0.39, r * 0.6])
    .fill({ color: CRYSTAL_BLUE }).stroke({ color: INK, width: outlineWidth(r) });
  shards.poly([r * 0.2, r * 0.56, r * 0.48, -r * 0.68, r * 0.82, r * 0.08, r * 0.65, r * 0.62])
    .fill({ color: ELECTRIC_BLUE }).stroke({ color: INK, width: outlineWidth(r) });
  root.addChild(shards);

  const facets = new Graphics();
  facets.poly([-r * 0.03, -r * 0.69, r * 0.1, r * 0.24, r * 0.25, -r * 0.35]).fill({ color: OFF_WHITE, alpha: 0.5 });
  facets.poly([r * 0.48, -r * 0.51, r * 0.57, r * 0.18, r * 0.72, r * 0.05]).fill({ color: 0xd5f4ff, alpha: 0.44 });
  root.addChild(facets);
  addSpark(root, -r * 0.66, -r * 0.47, r * 0.18, OFF_WHITE);
}

function drawCore(root: Container, r: number): void {
  addGlow(root, r, REACTOR_ORANGE, 0.44);

  const housing = new Graphics();
  housing.poly([
    -r * 0.64, -r * 0.48, -r * 0.25, -r * 0.76, r * 0.27, -r * 0.72,
    r * 0.66, -r * 0.4, r * 0.74, r * 0.18, r * 0.43, r * 0.65,
    -r * 0.18, r * 0.76, -r * 0.68, r * 0.38
  ]).fill({ color: 0x67301f }).stroke({ color: INK, width: outlineWidth(r) });
  root.addChild(housing);

  const reactor = new Graphics();
  reactor.circle(0, 0, r * 0.52).fill({ color: REACTOR_ORANGE }).stroke({ color: GOLD, width: outlineWidth(r) * 0.65 });
  reactor.circle(0, 0, r * 0.28).fill({ color: REACTOR_YELLOW }).stroke({ color: INK, width: outlineWidth(r) * 0.42 });
  reactor.circle(-r * 0.08, -r * 0.1, r * 0.09).fill({ color: OFF_WHITE, alpha: 0.82 });
  root.addChild(reactor);

  for (const [x, y, rotation] of [
    [-0.72, -0.08, -0.12], [0.7, -0.11, 0.12], [-0.42, 0.67, -0.68], [0.45, 0.63, 0.62]
  ] as const) {
    const clamp = new Graphics();
    clamp.roundRect(-r * 0.13, -r * 0.1, r * 0.26, r * 0.2, r * 0.05).fill({ color: METAL }).stroke({ color: INK, width: outlineWidth(r) * 0.5 });
    clamp.x = r * x;
    clamp.y = r * y;
    clamp.rotation = rotation;
    root.addChild(clamp);
  }
  addSpark(root, r * 0.59, -r * 0.54, r * 0.19, ACID_YELLOW);
}

function drawDiamond(root: Container, r: number): void {
  addGlow(root, r, ELECTRIC_BLUE, 0.31);

  const gem = new Graphics();
  gem.poly([
    0, -r * 0.9, r * 0.5, -r * 0.58, r * 0.76, -r * 0.1,
    r * 0.45, r * 0.58, 0, r * 0.86, -r * 0.5, r * 0.58,
    -r * 0.75, -r * 0.08, -r * 0.46, -r * 0.6
  ]).fill({ color: 0x3a9fff }).stroke({ color: INK, width: outlineWidth(r) });
  root.addChild(gem);

  const facets = new Graphics();
  facets.poly([0, -r * 0.78, r * 0.22, -r * 0.12, 0, r * 0.7, -r * 0.2, -r * 0.1]).fill({ color: 0xb7efff, alpha: 0.75 });
  facets.poly([-r * 0.63, -r * 0.08, -r * 0.2, -r * 0.11, 0, r * 0.7, -r * 0.4, r * 0.48]).fill({ color: 0x245fb8, alpha: 0.68 });
  facets.poly([r * 0.22, -r * 0.11, r * 0.63, -r * 0.08, r * 0.4, r * 0.48, 0, r * 0.7]).fill({ color: 0x72cfff, alpha: 0.55 });
  root.addChild(facets);
  addSpark(root, -r * 0.48, -r * 0.58, r * 0.2, OFF_WHITE, 0.2);
}

function drawCrown(root: Container, r: number): void {
  addGlow(root, r, GOLD, 0.34);

  const crown = new Graphics();
  crown.poly([
    -r * 0.76, r * 0.48, -r * 0.67, -r * 0.45, -r * 0.29, -r * 0.06,
    -r * 0.05, -r * 0.78, r * 0.22, -r * 0.02, r * 0.7, -r * 0.48,
    r * 0.75, r * 0.46
  ]).fill({ color: GOLD }).stroke({ color: INK, width: outlineWidth(r) });
  crown.roundRect(-r * 0.7, r * 0.34, r * 1.4, r * 0.3, r * 0.07).fill({ color: REACTOR_YELLOW }).stroke({ color: INK, width: outlineWidth(r) * 0.65 });
  root.addChild(crown);

  const energyBand = new Graphics();
  energyBand.roundRect(-r * 0.52, r * 0.4, r * 1.04, r * 0.1, r * 0.04).fill({ color: PLASMA_PURPLE });
  energyBand.circle(-r * 0.38, r * 0.45, r * 0.07).fill({ color: ELECTRIC_BLUE });
  energyBand.circle(0, r * 0.45, r * 0.09).fill({ color: PLASMA_PURPLE });
  energyBand.circle(r * 0.39, r * 0.45, r * 0.07).fill({ color: ELECTRIC_BLUE });
  root.addChild(energyBand);

  const crookedTip = new Graphics();
  crookedTip.poly([r * 0.57, -r * 0.48, r * 0.75, -r * 0.64, r * 0.7, -r * 0.39]).fill({ color: REACTOR_ORANGE }).stroke({ color: INK, width: outlineWidth(r) * 0.48 });
  root.addChild(crookedTip);
  addSpark(root, -r * 0.55, -r * 0.57, r * 0.18, PLASMA_PURPLE);
}

function drawLightning(root: Container, r: number): void {
  addGlow(root, r, REACTOR_YELLOW, 0.39);

  const underBolt = new Graphics();
  underBolt.poly([
    -r * 0.04, -r * 0.9, r * 0.56, -r * 0.31, r * 0.24, -r * 0.18,
    r * 0.5, r * 0.1, r * 0.08, r * 0.05, r * 0.29, r * 0.84,
    -r * 0.58, r * 0.12, -r * 0.22, r * 0.04
  ]).fill({ color: SHADOW, alpha: 0.8 });
  underBolt.x = r * 0.08;
  underBolt.y = r * 0.08;
  root.addChild(underBolt);

  const bolt = new Graphics();
  bolt.poly([
    -r * 0.08, -r * 0.92, r * 0.54, -r * 0.3, r * 0.18, -r * 0.18,
    r * 0.44, r * 0.06, r * 0.04, r * 0.02, r * 0.24, r * 0.83,
    -r * 0.58, r * 0.1, -r * 0.19, r * 0.01
  ]).fill({ color: GOLD }).stroke({ color: INK, width: outlineWidth(r) });
  root.addChild(bolt);

  const arc = new Graphics();
  arc.poly([-r * 0.64, -r * 0.36, -r * 0.45, -r * 0.48, -r * 0.5, -r * 0.27, -r * 0.28, -r * 0.35])
    .stroke({ color: ELECTRIC_BLUE, width: outlineWidth(r) * 0.45, alpha: 0.95 });
  arc.poly([r * 0.42, r * 0.37, r * 0.64, r * 0.27, r * 0.56, r * 0.48, r * 0.77, r * 0.39])
    .stroke({ color: PLASMA_PURPLE, width: outlineWidth(r) * 0.42, alpha: 0.95 });
  root.addChild(arc);
  addSpark(root, r * 0.55, -r * 0.56, r * 0.2, OFF_WHITE);
}

function drawComet(root: Container, r: number): void {
  addGlow(root, r, PLASMA_PURPLE, 0.36);

  const tail = new Graphics();
  tail.poly([-r * 0.86, r * 0.55, -r * 0.62, r * 0.02, -r * 0.12, -r * 0.28, r * 0.08, r * 0.18, -r * 0.31, r * 0.46])
    .fill({ color: DEEP_PURPLE }).stroke({ color: INK, width: outlineWidth(r) * 0.72 });
  tail.poly([-r * 0.75, r * 0.35, -r * 0.46, -r * 0.05, -r * 0.08, -r * 0.2, r * 0.04, r * 0.07, -r * 0.27, r * 0.29])
    .fill({ color: PLASMA_PURPLE });
  tail.poly([-r * 0.63, r * 0.22, -r * 0.36, r * 0.01, -r * 0.08, -r * 0.08, -r * 0.22, r * 0.16])
    .fill({ color: ELECTRIC_BLUE, alpha: 0.72 });
  root.addChild(tail);

  const head = new Graphics();
  head.circle(r * 0.26, -r * 0.16, r * 0.49).fill({ color: PLASMA_PURPLE }).stroke({ color: INK, width: outlineWidth(r) });
  head.circle(r * 0.12, -r * 0.31, r * 0.17).fill({ color: OFF_WHITE, alpha: 0.64 });
  head.circle(r * 0.43, -r * 0.01, r * 0.1).fill({ color: 0x7b30bc, alpha: 0.8 });
  root.addChild(head);
  addSpark(root, r * 0.65, -r * 0.48, r * 0.2, OFF_WHITE, 0.25);
}

function drawWild(root: Container, r: number): void {
  addGlow(root, r, PLASMA_PURPLE, 0.48);

  const shadow = new Graphics();
  shadow.poly(starPoints(r * 0.88, r * 0.4, 5, -Math.PI / 2 + 0.06)).fill({ color: SHADOW, alpha: 0.82 });
  shadow.x = r * 0.08;
  shadow.y = r * 0.08;
  root.addChild(shadow);

  const outer = new Graphics();
  outer.poly(starPoints(r * 0.88, r * 0.41, 5, -Math.PI / 2 + 0.03)).fill({ color: GOLD }).stroke({ color: INK, width: outlineWidth(r) });
  root.addChild(outer);

  const inner = new Graphics();
  inner.poly(starPoints(r * 0.61, r * 0.26, 5, -Math.PI / 2 + 0.03)).fill({ color: PLASMA_PURPLE }).stroke({ color: DEEP_PURPLE, width: outlineWidth(r) * 0.42 });
  root.addChild(inner);
  addRivet(root, 0, r * 0.08, r * 0.09, ELECTRIC_BLUE);
  addSpark(root, r * 0.53, -r * 0.5, r * 0.22, OFF_WHITE);
}

function drawBomb(root: Container, r: number): void {
  addGlow(root, r, PLASMA_PURPLE, 0.34);

  const bomb = new Graphics();
  bomb.circle(-r * 0.05, r * 0.12, r * 0.64).fill({ color: 0x18151d }).stroke({ color: INK, width: outlineWidth(r) });
  bomb.ellipse(-r * 0.28, -r * 0.16, r * 0.25, r * 0.13).fill({ color: 0x777080, alpha: 0.48 });
  bomb.roundRect(r * 0.17, -r * 0.62, r * 0.32, r * 0.22, r * 0.06).fill({ color: METAL_DARK }).stroke({ color: INK, width: outlineWidth(r) * 0.55 });
  root.addChild(bomb);

  const fuse = new Graphics();
  fuse.roundRect(r * 0.36, -r * 0.83, r * 0.18, r * 0.42, r * 0.06).fill({ color: GOLD }).stroke({ color: INK, width: outlineWidth(r) * 0.5 });
  fuse.rotation = 0.42;
  root.addChild(fuse);

  const skull = new Graphics();
  skull.circle(-r * 0.18, r * 0.04, r * 0.18).fill({ color: OFF_WHITE }).stroke({ color: INK, width: outlineWidth(r) * 0.42 });
  skull.circle(r * 0.14, r * 0.04, r * 0.18).fill({ color: OFF_WHITE }).stroke({ color: INK, width: outlineWidth(r) * 0.42 });
  skull.roundRect(-r * 0.23, r * 0.2, r * 0.43, r * 0.24, r * 0.05).fill({ color: OFF_WHITE }).stroke({ color: INK, width: outlineWidth(r) * 0.38 });
  skull.circle(-r * 0.17, r * 0.05, r * 0.065).fill({ color: INK });
  skull.circle(r * 0.13, r * 0.05, r * 0.065).fill({ color: INK });
  skull.poly([-r * 0.04, r * 0.15, r * 0.04, r * 0.15, 0, r * 0.23]).fill({ color: INK });
  root.addChild(skull);
  addSpark(root, r * 0.65, -r * 0.68, r * 0.26, REACTOR_ORANGE, 0.22);
  addSpark(root, r * 0.48, -r * 0.83, r * 0.15, PLASMA_PURPLE, -0.2);
}

function drawChaos(root: Container, r: number): void {
  addGlow(root, r, PLASMA_PURPLE, 0.52);

  const ring = new Graphics();
  ring.circle(0, 0, r * 0.78).stroke({ color: METAL, width: outlineWidth(r) * 1.15, alpha: 0.98 });
  ring.circle(0, 0, r * 0.68).stroke({ color: METAL_DARK, width: outlineWidth(r) * 0.42, alpha: 0.9 });
  root.addChild(ring);

  const breaks = new Graphics();
  breaks.roundRect(-r * 0.18, -r * 0.93, r * 0.37, r * 0.34, r * 0.05).fill({ color: SHADOW });
  breaks.roundRect(r * 0.48, r * 0.39, r * 0.38, r * 0.34, r * 0.05).fill({ color: SHADOW });
  breaks.roundRect(-r * 0.82, r * 0.28, r * 0.34, r * 0.31, r * 0.05).fill({ color: SHADOW });
  root.addChild(breaks);

  const vortex = new Graphics();
  vortex.ellipse(0, 0, r * 0.61, r * 0.31).stroke({ color: PLASMA_PURPLE, width: outlineWidth(r) * 0.92, alpha: 0.98 });
  vortex.ellipse(0, 0, r * 0.43, r * 0.2).stroke({ color: 0xd38cff, width: outlineWidth(r) * 0.58, alpha: 0.94 });
  vortex.ellipse(0, 0, r * 0.25, r * 0.1).fill({ color: SHADOW }).stroke({ color: OFF_WHITE, width: outlineWidth(r) * 0.3, alpha: 0.78 });
  vortex.rotation = -0.5;
  root.addChild(vortex);

  addRivet(root, r * 0.63, -r * 0.34, r * 0.08, GOLD);
  addRivet(root, -r * 0.53, -r * 0.48, r * 0.07, ELECTRIC_BLUE);
  addSpark(root, -r * 0.61, -r * 0.25, r * 0.18, TOXIC_GREEN);
  addSpark(root, r * 0.55, r * 0.56, r * 0.16, REACTOR_ORANGE, 0.2);
}

function drawMultiplier(root: Container, r: number): void {
  addGlow(root, r, REACTOR_ORANGE, 0.5);

  const flame = new Graphics();
  flame.poly([
    -r * 0.82, r * 0.48, -r * 0.62, -r * 0.22, -r * 0.39, r * 0.01,
    -r * 0.08, -r * 0.79, r * 0.11, -r * 0.19, r * 0.42, -r * 0.58,
    r * 0.35, r * 0.06, r * 0.79, r * 0.35, r * 0.31, r * 0.76,
    -r * 0.25, r * 0.68
  ]).fill({ color: REACTOR_ORANGE }).stroke({ color: INK, width: outlineWidth(r) * 0.82 });
  root.addChild(flame);

  const innerFlame = new Graphics();
  innerFlame.poly([-r * 0.45, r * 0.43, -r * 0.25, -r * 0.08, -r * 0.04, -r * 0.55, r * 0.14, -r * 0.05, r * 0.44, r * 0.24, r * 0.18, r * 0.53])
    .fill({ color: REACTOR_YELLOW, alpha: 0.9 });
  root.addChild(innerFlame);

  const x = new Container();
  for (const rotation of [Math.PI / 4, -Math.PI / 4]) {
    const bar = new Graphics();
    bar.roundRect(-r * 0.11, -r * 0.48, r * 0.22, r * 0.96, r * 0.065).fill({ color: GOLD }).stroke({ color: INK, width: outlineWidth(r) * 0.58 });
    bar.rotation = rotation;
    x.addChild(bar);
  }
  x.x = -r * 0.23;
  x.y = r * 0.03;
  root.addChild(x);

  const two = new Container();
  const top = new Graphics();
  top.roundRect(-r * 0.03, -r * 0.39, r * 0.43, r * 0.14, r * 0.05).fill({ color: GOLD }).stroke({ color: INK, width: outlineWidth(r) * 0.52 });
  const middle = new Graphics();
  middle.roundRect(-r * 0.03, -r * 0.07, r * 0.46, r * 0.14, r * 0.05).fill({ color: GOLD }).stroke({ color: INK, width: outlineWidth(r) * 0.52 });
  middle.rotation = -0.62;
  const bottom = new Graphics();
  bottom.roundRect(-r * 0.03, r * 0.27, r * 0.46, r * 0.14, r * 0.05).fill({ color: GOLD }).stroke({ color: INK, width: outlineWidth(r) * 0.52 });
  two.addChild(top, middle, bottom);
  two.x = r * 0.25;
  two.y = r * 0.01;
  root.addChild(two);

  addSpark(root, r * 0.62, -r * 0.52, r * 0.21, PLASMA_PURPLE);
  addSpark(root, -r * 0.57, -r * 0.5, r * 0.16, OFF_WHITE, -0.2);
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
