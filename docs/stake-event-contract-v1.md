# CHAOS REELS — Stake Event Contract v1

Status: **development contract for Stake Engine integration**.

This document defines the deterministic boundary between a published/RGS-selected CHAOS REELS outcome and the frontend presentation layer.

## Principle

The frontend never generates symbols, clusters, feature triggers, refill values, wins, or replacement outcomes.

A Stake round supplies an ordered `events[]` sequence. CHAOS REELS validates that sequence and converts it into the same `SpinPresentationOutcome` consumed by the frontend state machine and Pixi renderer.

If data is unknown, malformed, inconsistent, or out of order, parsing fails. There is no client-side RNG fallback.

## Runtime envelope

The frontend adapter expects runtime metadata around the event array:

```ts
{
  roundId: string;
  simulationId: string | number;
  mode: string;
  payoutMultiplier: number;
  events: unknown[];
}
```

`roundId` identifies the RGS runtime round.

`simulationId` identifies the selected published simulation/book entry when supplied by the integration layer.

`mode` identifies the game mode used for the play request.

The book envelope stores `payoutMultiplier` in integer hundredths of the base bet. CHAOS REELS v1 validates it as `round(totalWin × 100)`. Stake's wallet and public replay API responses express the multiplier in decimal bet multiples. The frontend converts these responses to book units before validating the events. A payout of 8.20× arrives as `8.2` on the API and is stored as `820` in the book envelope.

## Event rules

Every event has:

- `index`: zero-based sequential event index
- `type`: event discriminator

Indices must be exactly `0, 1, 2, ...` with no gaps or duplicates.

The first event must be `spin_start`. The last event must be `final`.

## Symbol rules

Valid board symbols are:

- normal cluster symbols: `plasma`, `orb`, `crystal`, `core`, `diamond`, `crown`, `lightning`, `comet`
- special symbols: `wild`, `bomb`, `chaos`, `multiplier`, `scatter`

`scatter` is a dedicated Free Spins trigger symbol, not a replacement for `multiplier`.

Scatter constraints:

- a board may contain at most one Scatter per reel/column
- 3 or more Scatters award the Scatter pay and trigger Free Spins
- Scatter pays are evaluated by count anywhere on the 7 reels, independently of cluster wins

## `spin_start`

Required fields:

```ts
{
  index: 0,
  type: "spin_start",
  contractVersion: "1",
  initialBoard: Board,
  audit?: {
    serverSeedHash?: string,
    clientSeed?: string,
    nonce?: number
  }
}
```

`initialBoard` is always required, including losing spins with zero cascades. This is necessary for deterministic replay.

Audit seed fields are optional. Stake-v1 replay must not depend on them being present.

## `cascade`

```ts
{
  index: number,
  type: "cascade",
  id: string,
  source: "base" | "chaos_event" | "chaos_core" | "chaos_run" | "free_spins",
  gravity: "down" | "up",
  boardBefore: Board,
  boardAfterRemoval: Board,
  boardAfterRefill: Board,
  removedCells: Position[],
  winAfter: number,
  chain: number,
  chaosEnergyAfter: number
}
```

The three board snapshots are presentation-authoritative. The frontend derives visual movement from them but does not derive new symbols.

`winAfter` is cumulative across the full paid round.

`chain` is the displayed chain/cascade state for that event.

`chaosEnergyAfter` is the visible meter value after that cascade.

## Feature phases

Feature playback is bracketed explicitly with `feature_start` and `feature_end`.

### `feature_start`

```ts
{
  index: number,
  type: "feature_start",
  phase: "chaos_event" | "chaos_core" | "chaos_run_round" | "free_spins_round",
  id: string,
  label: string,
  initialBoard: Board,
  round?: number,
  level?: number,
  livesAfter?: number,
  spin?: number,
  spinsRemaining?: number
}
```

For `chaos_run_round`, `round`, `level`, and `livesAfter` are required.

For `free_spins_round`, `spin` and `spinsRemaining` are required.

Cascades between the start/end events must use the matching source:

- `chaos_event` → `source: "chaos_event"`
- `chaos_core` → `source: "chaos_core"`
- `chaos_run_round` → `source: "chaos_run"`
- `free_spins_round` → `source: "free_spins"`

### `feature_end`

```ts
{
  index: number,
  type: "feature_end",
  phase: "chaos_event" | "chaos_core" | "chaos_run_round" | "free_spins_round",
  id: string,
  winAfter: number,
  chaosEnergyAfter: number,
  finalBoard: Board
}
```

The `id` and `phase` must match the active `feature_start`.

The declared `finalBoard` must equal the last cascade refill board, or the feature's initial board when the feature contains no cascades.

CHAOS RUN is represented as one bracketed phase per round so lives/level state remains explicit and replayable.

## `final`

```ts
{
  index: number,
  type: "final",
  totalWin: number,
  finalChaosEnergy: number,
  finalBoard: Board,
  capped: boolean
}
```

This event is authoritative for the final presentation state.

The adapter additionally verifies:

```text
payoutMultiplier == round(totalWin × 100)
```

The math/RGS outcome enforces the 10,000× hard cap. Before playback, the frontend validates the envelope, cumulative wins, final win and `capped` flag against the configured math cap. It displays the supplied values after validation.

## Replay identity

A parsed presentation stores:

- RGS `roundId`
- published `simulationId`
- mode
- payout multiplier
- cap flag
- event-contract version
- optional audit seed metadata

Replaying the same validated envelope must produce the same `SpinPresentationOutcome` and therefore the same frontend state/board sequence.

## Losing spins

A losing spin is valid with:

1. `spin_start` containing the complete initial board
2. zero base cascades
3. optional feature phases only if they are actually present in the outcome
4. `final` containing the same or explicitly transformed final board and zero/feature total win

The event producer must therefore always retain the paid spin's initial board independently of whether a winning cascade exists.

## Versioning

Current contract version: **`1`**.

Unknown contract versions are rejected. Any incompatible schema change requires a new version rather than silent interpretation changes.

## Implementation

Frontend parser:

- `frontend/src/lib/stakeEvents.ts`

Presentation contract:

- `frontend/src/lib/presentation.ts`

Fixed round-trip development fixture:

- `frontend/src/lib/mockStakeRound.ts`

State-machine consumer:

- `frontend/src/lib/stateMachine.ts`

No production Stake credentials or live session are required for this contract test. Live `/wallet/authenticate`, `/wallet/play`, resume, and `/wallet/end-round` integration belongs to 5DU-51.
