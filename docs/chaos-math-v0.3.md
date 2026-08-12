# CHAOS REELS — Chaos Math v0.3

Status: **100M development-math verification complete**. Final v0.3 calibration is frozen at **96.00% target RTP** with `CHAOS_EVENT_PAYOUT_SCALE = 10.56`. Platform/certification review remains a later QA gate.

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

A Chaos symbol activates when it is adjacent, including diagonal adjacency, to the actual removal area of a winning cascade/bomb event. Activated Chaos symbols are removed so the same symbol cannot repeatedly charge the meter.

Chain 7+ remains an automatic alternative Chaos threshold condition.

Final 100M v2 validation measured Chaos at **0.952324% ≈ 1 / 105.01 paid spins**.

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

`CHAOS_EVENT_PAYOUT_SCALE = 10.56` is the **final v0.3 development value**. It remains isolated from board probabilities and individual cluster pays.

The first 100M gate at scale 10.4 measured 95.87458% RTP, with the 96% target just outside the empirical chunk-level 95% interval. That triggered one isolated scale correction. A fresh independent 100M sample at scale 10.56 measured 96.01097%, with 96% comfortably inside the measured interval. No further tuning is justified.

## CHAOS RUN

A CHAOS RUN can start only after a genuine Chaos trigger. Trigger probability after Chaos Mode: **42%**.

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

The feature uses fresh deterministic 7×7 boards and the same cluster/special resolver. Global CHAOS RUN payout scale: **5.5×**.

Final 100M v2 validation measured CHAOS RUN at **0.406859% ≈ 1 / 245.79 paid spins**.

## CHAOS CORE

Independent rare signature trigger: **1 / 800 paid spins**.

Outcomes:

- Wild Burst — 45%
- Board Rebuild — 30%
- Double Chaos — 20%
- CHAOS RUN — 5%

Wild Burst converts 8 normal cells to Wild before resolving the board, with a 2× Core payout scale.

Board Rebuild resolves 3 fresh deterministic boards, each with a 2× Core payout scale.

Double Chaos executes two complete Chaos Events sequentially, with the second event operating on the final board of the first event.

CHAOS RUN starts the same 3-life run model used by a normal Chaos trigger.

Final 100M v2 validation measured CORE at **0.125613% ≈ 1 / 796.10 paid spins**.

## Final 100M RTP verification

Independent v2 sample: **100,000,000 paid spins**, split across 100 deterministic 1M chunks.

- Base + normal specials: **78.408009%**
- Chaos Events: **7.712441%**
- CHAOS RUN: **7.792022%**
- CHAOS CORE: **2.098503%**
- Total measured RTP: **96.010970%**
- Design target: **96.000000%**
- Difference: **+0.010970 percentage points**
- Empirical chunk-level 95% interval: **95.891726% – 96.130214%**
- Hit rate: **22.659276%**

The 96% target is inside the measured interval. v0.3 development math is therefore frozen at scale **10.56**.

See `docs/math-validation-v0.3-100m.md` for the full calibration history and tail distribution.

## Max Win and payout tail

Hard Max Win: **10,000× BET**.

The 100M v2 sample observed:

- ≥1000×: **0.000207%**
- ≥5000×: **0.000004%** — 4 events
- ≥10,000×: **0.000001%** — 1 event
- Max observed: **10,000×**
- Natural max-win cap hits: **1 / 100,000,000 paid spins** in this sample

The natural cap event paid exactly 10,000×. Separate deterministic CI edge-case tests also verify replay equality, `recordBoards` invariance, non-negative payouts and hard-cap invariants.

## Replay requirements

Each cascade records its source (`base`, `chaos_event`, `chaos_run`, `chaos_core`), payout scale, Chaos energy, Chaos-symbol activations and existing Wild/Bomb/Multiplier data.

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
- whether the 10,000× cap was hit

This keeps every feature outcome deterministic and auditable from the seed/RNG stream.

## Freeze rule

Do not retune v0.3 from smaller samples. Any future math change must be driven by a documented QA/platform/certification requirement and must trigger fresh large-sample validation.
