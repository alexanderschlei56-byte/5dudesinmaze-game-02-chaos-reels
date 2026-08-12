# CHAOS REELS — Math Targets v0.1

Status: development targets, not certified production math.

## Final game targets

- Final RTP target: **96.00%**
- Volatility target: **Medium/High**
- Hard Max Win: **10,000× bet**
- Final hit-rate target: **22–28%**
- Final average cascades per spin target: **0.25–0.45**
- Chaos Event target frequency: **1 / 80–120 spins**
- CHAOS CORE target frequency: **1 / 750–1,500 spins**
- CHAOS RUN target frequency: **1 / 200–300 spins**

## Base-game budget for v0.1

The first engine deliberately resolves only normal-symbol clusters plus cascade chain multipliers. Wild, Bomb, Chaos and Multiplier symbols can appear on the board but do not yet execute special behavior.

Base-game RTP target for this stage: **~56%**.

This leaves roughly 40 RTP percentage points available for the later feature layers. Their exact split is intentionally not frozen until 5DU-45 and 5DU-46 are simulated independently.

## v0.1 benchmark

Deterministic simulation using seed prefix `chaos-reels-v0.1`, 1,000,000 spins, 1 unit bet per spin:

- Total win: **560,110.00195 units**
- Base RTP: **56.0110%**
- Base hit rate: **18.799%**
- Average cascades/spin: **0.206452**
- Average win on winning spin: **2.97947×**
- Maximum observed win: **57.87×**
- Chain-7 threshold hits in this sample: **0**

The missing hit-rate and feature frequency are expected to come from later Wild/Bomb/Multiplier and Chaos mechanics. Chain 7 alone is intentionally not relied upon as the primary Chaos trigger.

## Validation ladder

1. 1M spins — rapid tuning
2. 10M spins — distribution and feature-frequency tuning
3. 100M spins — final statistical validation before release math is frozen

Track RTP, hit rate, cascade distribution, feature frequencies, payout buckets, tail risk, maximum observed win and Max-Win frequency at every stage.
