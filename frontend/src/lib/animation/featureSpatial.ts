import { positionKey, type Board, type GravityDirection, type PlaybackSequence, type Position } from '../outcome';
import type { FeatureVfxProfile } from './featureVfx';

function changedPositions(before: Board, after: Board): Position[] {
  const changed: Position[] = [];
  for (let row = 0; row < 7; row += 1) {
    for (let col = 0; col < 7; col += 1) {
      if (before[row]?.[col] !== after[row]?.[col]) changed.push({ row, col });
    }
  }
  return changed;
}

function collectAffectedPositions(sequence: PlaybackSequence): Position[] {
  const unique = new Map<string, Position>();

  for (const cascade of sequence.cascades) {
    for (const position of cascade.removedCells) unique.set(positionKey(position), position);
  }

  if (unique.size === 0) {
    const finalBoard = sequence.cascades.at(-1)?.boardAfterRefill ?? sequence.initialBoard;
    for (const position of changedPositions(sequence.initialBoard, finalBoard)) {
      unique.set(positionKey(position), position);
    }
  }

  return [...unique.values()];
}

export function withFeatureSpatialProfile(
  profile: FeatureVfxProfile,
  sequence: PlaybackSequence,
  transform?: { positions?: Position[]; gravity?: GravityDirection }
): FeatureVfxProfile {
  const affected = transform?.positions ?? collectAffectedPositions(sequence);
  const direction = transform?.gravity ?? sequence.cascades[0]?.gravity;

  if (affected.length === 0) {
    return {
      ...profile,
      focusX: 50,
      focusY: 50,
      ...(direction ? { direction } : {}),
      affectedCells: 0
    };
  }

  const row = affected.reduce((sum, position) => sum + position.row, 0) / affected.length;
  const col = affected.reduce((sum, position) => sum + position.col, 0) / affected.length;

  return {
    ...profile,
    focusX: ((col + 0.5) / 7) * 100,
    focusY: ((row + 0.5) / 7) * 100,
    ...(direction ? { direction } : {}),
    affectedCells: affected.length
  };
}
