import { assertPlaybackSequence, type Board, type PlaybackSequence } from './outcome';

const initialBoard: Board = [
  ['orb', 'crystal', 'core', 'diamond', 'crown', 'lightning', 'comet'],
  ['crystal', 'core', 'diamond', 'crown', 'lightning', 'comet', 'orb'],
  ['core', 'diamond', 'crown', 'lightning', 'comet', 'orb', 'crystal'],
  ['diamond', 'crown', 'lightning', 'comet', 'orb', 'crystal', 'core'],
  ['plasma', 'plasma', 'crown', 'orb', 'crystal', 'core', 'diamond'],
  ['plasma', 'orb', 'comet', 'crystal', 'core', 'diamond', 'crown'],
  ['plasma', 'plasma', 'comet', 'core', 'diamond', 'crown', 'lightning']
];

const firstAfterRemoval: Board = [
  ['orb', 'crystal', 'core', 'diamond', 'crown', 'lightning', 'comet'],
  ['crystal', 'core', 'diamond', 'crown', 'lightning', 'comet', 'orb'],
  ['core', 'diamond', 'crown', 'lightning', 'comet', 'orb', 'crystal'],
  ['diamond', 'crown', 'lightning', 'comet', 'orb', 'crystal', 'core'],
  [null, null, 'crown', 'orb', 'crystal', 'core', 'diamond'],
  [null, 'orb', 'comet', 'crystal', 'core', 'diamond', 'crown'],
  [null, null, 'comet', 'core', 'diamond', 'crown', 'lightning']
];

const firstAfterRefill: Board = [
  ['crown', 'crown', 'core', 'diamond', 'crown', 'lightning', 'comet'],
  ['crown', 'crown', 'diamond', 'crown', 'lightning', 'comet', 'orb'],
  ['crown', 'crystal', 'crown', 'lightning', 'comet', 'orb', 'crystal'],
  ['orb', 'core', 'lightning', 'comet', 'orb', 'crystal', 'core'],
  ['crystal', 'diamond', 'crown', 'orb', 'crystal', 'core', 'diamond'],
  ['core', 'crown', 'comet', 'crystal', 'core', 'diamond', 'crown'],
  ['diamond', 'orb', 'comet', 'core', 'diamond', 'crown', 'lightning']
];

const secondAfterRemoval: Board = [
  [null, null, 'core', 'diamond', 'crown', 'lightning', 'comet'],
  [null, null, 'diamond', 'crown', 'lightning', 'comet', 'orb'],
  [null, 'crystal', 'crown', 'lightning', 'comet', 'orb', 'crystal'],
  ['orb', 'core', 'lightning', 'comet', 'orb', 'crystal', 'core'],
  ['crystal', 'diamond', 'crown', 'orb', 'crystal', 'core', 'diamond'],
  ['core', 'crown', 'comet', 'crystal', 'core', 'diamond', 'crown'],
  ['diamond', 'orb', 'comet', 'core', 'diamond', 'crown', 'lightning']
];

const secondAfterRefill: Board = [
  ['orb', 'crystal', 'core', 'diamond', 'crown', 'lightning', 'comet'],
  ['crystal', 'core', 'diamond', 'crown', 'lightning', 'comet', 'orb'],
  ['core', 'diamond', 'crown', 'lightning', 'comet', 'orb', 'crystal'],
  ['diamond', 'crown', 'lightning', 'comet', 'orb', 'crystal', 'core'],
  ['wild', 'orb', 'crown', 'orb', 'crystal', 'core', 'diamond'],
  ['bomb', 'chaos', 'comet', 'crystal', 'core', 'diamond', 'crown'],
  ['multiplier', 'lightning', 'comet', 'core', 'diamond', 'crown', 'lightning']
];

export const RENDERER_DEMO_SEQUENCE: PlaybackSequence = {
  id: '5du-49-fixed-renderer-demo-v1',
  initialBoard,
  cascades: [
    {
      id: 'down-cascade',
      index: 1,
      chainMultiplier: 1,
      gravity: 'down',
      boardBefore: initialBoard,
      boardAfterRemoval: firstAfterRemoval,
      boardAfterRefill: firstAfterRefill,
      removedCells: [
        { row: 4, col: 0 },
        { row: 4, col: 1 },
        { row: 5, col: 0 },
        { row: 6, col: 0 },
        { row: 6, col: 1 }
      ]
    },
    {
      id: 'gravity-flip-cascade',
      index: 2,
      chainMultiplier: 1.25,
      gravity: 'up',
      boardBefore: firstAfterRefill,
      boardAfterRemoval: secondAfterRemoval,
      boardAfterRefill: secondAfterRefill,
      removedCells: [
        { row: 0, col: 0 },
        { row: 0, col: 1 },
        { row: 1, col: 0 },
        { row: 1, col: 1 },
        { row: 2, col: 0 }
      ]
    }
  ]
};

assertPlaybackSequence(RENDERER_DEMO_SEQUENCE);
