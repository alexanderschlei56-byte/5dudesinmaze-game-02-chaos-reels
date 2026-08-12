# CHAOS REELS — Chaos Math v0.3

Status: implemented development math, pending large-sample tuning in 5DU-47.

## Design principle

CHAOS is generated from actual game-state events. The engine does not choose a target payout and build a board around it. A paid spin creates a deterministic board/cascade outcome, the per-spin Chaos Meter is calculated from those real events, and only then can feature mechanics alter or rebuild the board.

The Chaos Meter resets at the start of every paid spin.

## Chaos Meter

Threshold: **100 energy**.

Energy per event:

- Cluster 5–6: +8
- Cluster 7–9: +13
- Cluster 10–14: +22
- Cluster 15+: +36
- Wild used in a winning cluster: +9 each
- Bomb activation: +18 each
- Multiplier activation: +15 each
- Activated Chaos symbol: +45 each
- Chain 2: +9
- Chain 3: +18
- Chain 4: +27
- Chain 5: +36
- Chain 6+: +55

A Chaos symbol activates when it is adjacent (including diagonal adjacency) to the actual removal area of a winning cascade/bomb event. Activated Chaos symbols are removed so the same symbol cannot repeatedly charge the meter.

Chain 7+ remains an automatic alternative Chaos threshold condition.

Preliminary meter modeling puts the intended Chaos trigger around **1 / 90–110 paid spins**. The exact measured frequency is a 5DU-47 output.

## Chaos Events

Relative selection weights:

- Nuke: 30%
- Mutation: 22%
- Gravity Flip: 18%
- Chaos Swap: 15%
- Chain Reactor: 10%
- Overcharge: 5%

All events create or transform a board first and then pass that board back through the same cluster/cascade resolver.

### Nuke

Select a deterministic RNG position, remove its clipped 3×3 area, refill downward, then resolve new cascades.

### Mutation

Select two normal symbol types present on the board and mutate every occurrence of the source symbol into the target symbol before resolving clusters.

### Gravity Flip

Remove one deterministic row, refill upward and keep upward gravity for the event cascade sequence.

### Chaos Swap

Swap the outer three rows or columns around the center row/column, then resolve the transformed board.

### Chain Reactor

Trigger the 3×3 blast area of every Bomb currently present. If no Bomb exists, the event falls back to a Nuke operation.

### Overcharge

Convert three deterministic normal-symbol cells to Wild and resolve the board. Overcharge receives an additional 2× event payout scale because it is the rarest event.

`CHAOS_EVENT_PAYOUT_SCALE = 10.0` is a v0.3 calibration parameter. It is intentionally isolated so 5DU-47 can tune event EV without changing board probabilities or individual cluster pays.

## CHAOS RUN

A CHAOS RUN can start only after a genuine Chaos trigger. Current trigger probability after Chaos Mode: **42%**.

With an expected Chaos frequency near 1/100, this targets roughly **1 / 200–300 paid spins** for the run.

Rules:

- Start with 3 lives
- Maximum 3 lives
- A round with no winning cascade loses one life
- A successful cascade round keeps the current life
- A round with 4+ cascades restores one life, capped at 3
- Maximum 20 rounds as a deterministic safety bound
- Successful rounds advance the visible level up to Level 4 / Chaos

Level payout multipliers:

- Level 0: 1.00×
- Level 1: 1.25×
- Level 2: 1.50×
- Level 3: 2.00×
- Level 4 / Chaos: 3.00×

The feature uses fresh deterministic 7×7 boards and the same cluster/special resolver. Current global CHAOS RUN scale: **5.5×**. This is an EV calibration parameter for 5DU-47, not a player-selectable setting.

## CHAOS CORE

Independent rare signature trigger: **1 / 800 paid spins** in v0.3, inside the design target of 1 / 750–1,500.

Outcomes:

- Wild Burst — 45%
- Board Rebuild — 30%
- Double Chaos — 20%
- CHAOS RUN — 5%

Wild Burst converts 8 normal cells to Wild before resolving the board, with a 2× Core payout scale.

Board Rebuild resolves 3 fresh deterministic boards, each with a 2× Core payout scale.

Double Chaos executes two complete Chaos Events sequentially, with the second event operating on the final board of the first event.

CHAOS RUN starts the same 3-life run model used by a normal Chaos trigger.

## RTP budgeting target

The v0.2 pre-Chaos engine was around 78–79% RTP in preliminary calibration. v0.3 is designed so the remaining return is supplied by separately measurable components:

- Chaos Events: target ~7–9 RTP percentage points
- CHAOS RUN: target ~6–8 points
- CHAOS CORE: target ~1–2 points
- Final combined target: 96.00%

These are calibration budgets, not measured final RTP values. 5DU-47 must run the actual TypeScript engine at 1M, 10M and later 100M spins and report component RTPs before any production math is frozen.

## Replay requirements

Each cascade now records its source (`base`, `chaos_event`, `chaos_run`, `chaos_core`), payout scale, Chaos energy, Chaos-symbol activations and existing Wild/Bomb/Multiplier data.

The top-level spin result separately records:

- base win
- Chaos Event win
- CHAOS RUN win
- CHAOS CORE win
- final Chaos Meter value
- Chaos event identity
- Run rounds/lives/levels
- Core outcome
- total capped win

This keeps every feature outcome deterministic and auditable from the seed/RNG stream.
