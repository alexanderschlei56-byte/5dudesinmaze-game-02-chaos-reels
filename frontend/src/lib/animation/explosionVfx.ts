import { positionKey, type PlaybackCascade, type Position, type SymbolId } from '../outcome';

type ExplosionProfile = {
  color: number;
  light: number;
  fragments: number;
  reach: number;
  motion: 'pop' | 'shatter' | 'implode' | 'discharge';
};

const POP: ExplosionProfile = { color: 0x91ff69, light: 0xfff7ad, fragments: 4, reach: 0.56, motion: 'pop' };
const SHATTER: ExplosionProfile = { color: 0xffa247, light: 0xffffc4, fragments: 6, reach: 0.73, motion: 'shatter' };
const IMPLOSION: ExplosionProfile = { color: 0xb277ff, light: 0x79f3ff, fragments: 7, reach: 0.78, motion: 'implode' };
const DISCHARGE: ExplosionProfile = { color: 0x74edff, light: 0xf0afff, fragments: 8, reach: 0.85, motion: 'discharge' };

const EXPLOSION_PROFILES: Record<SymbolId, ExplosionProfile> = {
  plasma: POP,
  orb: POP,
  crystal: POP,
  core: POP,
  diamond: SHATTER,
  crown: SHATTER,
  lightning: SHATTER,
  comet: SHATTER,
  wild: IMPLOSION,
  bomb: { ...DISCHARGE, color: 0xff7950, light: 0xfff7ad },
  chaos: { ...DISCHARGE, color: 0xc471ff },
  multiplier: DISCHARGE,
  scatter: { ...DISCHARGE, color: 0xd2ff62, light: 0xfffac0 }
};

export const MAX_EXPLOSION_PARTICLES = 84;

export type ExplosionOrigin = {
  position: Position;
  profile: ExplosionProfile;
  fragments: { dx: number; dy: number }[];
};

export function planExplosion(cascade: PlaybackCascade, reducedMotion: boolean): ExplosionOrigin[] {
  const positions = new Map<string, Position>();
  for (const position of cascade.removedCells) positions.set(positionKey(position), position);
  if (positions.size === 0) return [];
  const fragmentsPerPosition = reducedMotion ? 0 : Math.floor(MAX_EXPLOSION_PARTICLES / positions.size);

  return [...positions.values()].flatMap((position) => {
    const symbol = cascade.boardBefore[position.row]?.[position.col];
    if (!symbol) return [];
    const profile = EXPLOSION_PROFILES[symbol];
    const count = Math.min(profile.fragments, fragmentsPerPosition);
    const offset = (position.row * 11 + position.col * 7) * 0.4;
    const fragments = Array.from({ length: count }, (_, index) => {
      const angle = offset + index * (Math.PI * 2 / count);
      return { dx: Math.cos(angle), dy: Math.sin(angle) };
    });
    return [{ position, profile, fragments }];
  });
}
