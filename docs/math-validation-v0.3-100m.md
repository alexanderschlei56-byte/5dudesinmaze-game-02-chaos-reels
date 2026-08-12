# CHAOS REELS — Math Validation v0.3 / 100M Final Gate

Status: **100M development-math validation passed**. The v0.3 payout calibration is frozen at `CHAOS_EVENT_PAYOUT_SCALE = 10.56`. Platform/certification review remains a later QA gate.

## Method

Each 100M sample is built from **100 independent deterministic 1M chunks**. The full TypeScript engine is used. Board generation, clusters, cascades, Wild/Bomb/Multiplier logic, Chaos Meter, Chaos Events, CHAOS RUN, CHAOS CORE and the 10,000× cap all remain server-deterministic.

CI also runs a separate deterministic edge-case gate covering replay equality, `recordBoards` invariance, non-negative payouts and hard-cap invariants.

## 100M v1 — scale 10.4

Seed set: `chaos-reels-100m-v1-0..99`

- RTP: **95.874580%**
- Target: **96.000000%**
- Difference: **-0.125420 percentage points**
- Chunk RTP sample SD: **0.617833 pp**
- Standard error: **0.061783 pp**
- Empirical 95% interval: **95.753485% – 95.995676%**

The 96.00% target sat just outside this interval. Per the predefined 100M decision rule, that was treated as meaningful evidence for one isolated EV correction rather than accepting the 10M freeze unchanged.

No board, feature-trigger, symbol-weight or frequency parameter was changed.

## Final correction

Only the isolated Chaos Event payout scale changed:

- before: **10.4**
- final: **10.56**

The adjustment was derived from the previously measured event-EV slope. No other math parameter changed.

## 100M v2 — final independent validation

Seed set: `chaos-reels-100m-v2-0..99`

- Paid spins: **100,000,000**
- RTP: **96.010970%**
- Target: **96.000000%**
- Difference: **+0.010970 percentage points**
- Chunk RTP sample SD: **0.608389 pp**
- Standard error: **0.060839 pp**
- Empirical 95% interval: **95.891726% – 96.130214%**
- Hit rate: **22.659276%**
- Average base cascades/spin: **0.25851012**
- Average winning-spin payout: **4.23716×**

The 96.00% design target lies comfortably inside the measured interval. **Scale 10.56 is frozen for v0.3.**

## Final feature frequencies

- Chaos: **0.952324%** ≈ **1 / 105.01 paid spins**
- CHAOS RUN: **0.406859%** ≈ **1 / 245.79 paid spins**
- CHAOS CORE: **0.125613%** ≈ **1 / 796.10 paid spins**

These remain inside the development targets.

## Final RTP components

- Base + normal specials: **78.408009%**
- Chaos Events: **7.712441%**
- CHAOS RUN: **7.792022%**
- CHAOS CORE: **2.098503%**
- Total: **96.010970%**

Component values are diagnostic accounting only; they are not player-selectable RTP modes.

## Final payout tail

- ≥10×: **1.198713%**
- ≥25×: **0.308800%**
- ≥50×: **0.135680%**
- ≥100×: **0.046142%**
- ≥250×: **0.005948%**
- ≥500×: **0.001042%**
- ≥1000×: **0.000207%**
- ≥5000×: **0.000004%** — 4 events / 100M
- ≥10,000×: **0.000001%** — 1 event / 100M

Maximum observed win: **10,000×**.

A natural max-win event occurred in chunk 36. Telemetry recorded exactly one `maxWinCapHit`, and the paid-spin output was exactly **10,000×**, matching the separate deterministic hard-cap edge-case tests.

## Final v0.3 calibration

- Board: **7×7**
- Minimum cluster: **5 orthogonally connected identical symbols**
- Base payout scale: **12.86**
- Chaos Event payout scale: **10.56**
- CHAOS RUN payout scale: **5.5**
- Chaos Meter threshold: **100**
- CHAOS RUN trigger after Chaos: **42%**
- CHAOS CORE trigger: **1 / 800**
- Hard Max Win: **10,000×**
- Target RTP: **96.00%**

## Decision

**v0.3 development math is finalized at scale 10.56.**

Do not reopen payout calibration from smaller samples. Any later math change must be driven by a documented QA/certification requirement and must trigger a fresh large-sample verification.

Data summaries:

- `docs/data/v0.3-100m-v1-summary.json`
- `docs/data/v0.3-100m-v2-summary.json`

The GitHub Actions aggregate artifacts remain the source for the full 100-chunk reports.
