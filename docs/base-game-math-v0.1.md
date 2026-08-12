# CHAOS REELS — Base Game Math v0.1

## Board

- 7×7 = 49 cells
- A normal win requires at least 5 identical symbols connected orthogonally.
- Winning symbols are removed simultaneously.
- Remaining symbols fall downward.
- Empty cells are refilled from the configured weighted symbol distribution.
- Cascades repeat until no normal cluster remains or the safety limit is reached.

## Symbol weights

| Symbol | Weight | Probability |
|---|---:|---:|
| Plasma | 160 | 16.0% |
| Orb | 150 | 15.0% |
| Crystal | 140 | 14.0% |
| Core | 130 | 13.0% |
| Diamond | 100 | 10.0% |
| Crown | 90 | 9.0% |
| Lightning | 80 | 8.0% |
| Comet | 70 | 7.0% |
| Wild | 30 | 3.0% |
| Bomb | 20 | 2.0% |
| Chaos | 15 | 1.5% |
| Multiplier | 15 | 1.5% |

Total weight: 1000.

Special symbols are generated in v0.1 but act as non-paying blockers until their dedicated math is implemented.

## Cluster paytable

The raw design paytable is kept human-readable and multiplied by a single global `BASE_PAYOUT_SCALE`. v0.1 uses **12.86**, calibrated by deterministic simulation to roughly 56% RTP for normal clusters including chain multipliers.

Cluster buckets: 5, 6, 7, 8, 9, 10–11, 12–14, 15–19, 20+.

Raw design values remain in `math/src/config.ts`; simulation tuning should change the global scale first and alter individual cells only when shaping distribution/volatility requires it.

## Chain multipliers

- Cascade 1: 1.00×
- Cascade 2: 1.25×
- Cascade 3: 1.50×
- Cascade 4: 2.00×
- Cascade 5: 3.00×
- Cascade 6+: 5.00× for the base benchmark
- Cascade 7+ also raises `chaosThresholdReached`; the actual Chaos Event resolution is added later.

The multiplier applies only to the current cascade payout, never retroactively to previous cascades.

## Determinism

v0.1 exposes a seeded RNG adapter for development and replay testing. It is **not cryptographic and not the final Provably Fair RNG**. The engine depends on a small `RandomSource` interface so the development PRNG can later be replaced by the Stake/server RNG source without changing cluster/cascade evaluation.
