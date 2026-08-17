# CHAOS REELS — Special Symbol Math v0.2

## Purpose

This layer adds Wild, Bomb and Multiplier behavior before the Chaos Meter / Chaos Events layer. The implementation is deterministic and replayable from the same seed.

## Symbol weights

Total weight remains 1000:

- Plasma 165
- Orb 154
- Crystal 144
- Core 134
- Diamond 103
- Crown 93
- Lightning 82
- Comet 72
- Wild 3
- Bomb 20
- Chaos 15
- Multiplier 15
- Scatter 0

Wild is only **0.3%** of symbol draws in v0.2. Early calibration showed that the original 3% Wild prototype produced excessive connectivity and pushed RTP far above target.

Scatter is defined as a dedicated Free Spins trigger symbol but remains weighted at 0 in the v0.2/v0.3 base-spin calibration until the Free Spins RTP layer is simulated and verified.

## Wild resolution

Wild substitutes for a normal symbol in orthogonally connected clusters.

For every normal symbol, the engine builds legal connected components containing that symbol and any orthogonally connected Wilds. If a Wild could belong to multiple winning candidates, the engine selects the non-overlapping assignment that produces the highest total legal cluster payout.

Tie-break order is deterministic:

1. higher total payout
2. larger total selected cluster size
3. stable symbol/position signature

No random decision is used for Wild assignment.

## Bomb resolution

A Bomb activates when its cell is within one row and one column of any winning-cluster cell, including diagonals.

An activated Bomb destroys its in-bounds 3×3 area. Destroyed non-winning symbols do not receive direct cash value. The larger removal mask only creates additional cascade opportunity.

Regular Bomb explosions do **not** recursively trigger other Bombs. Bomb-to-Bomb chain behavior is reserved for the later Chain Reactor Chaos Event.

## Multiplier resolution

Multiplier symbols activate only when destroyed by an active Bomb blast in this v0.2 layer.

Value distribution:

- 2×: 60%
- 3×: 25%
- 5×: 10%
- 10×: 4%
- 25×: 1%

If multiple Multiplier symbols are hit by the same cascade, their values multiply together. The resulting special multiplier applies only to the current cascade. The global 10,000× Max Win cap still applies to the complete spin.

## Scatter resolution

Scatter is independent from cluster wins and Multiplier symbols.

- Scatters can appear on any reel/column.
- A reel/column can contain at most one Scatter.
- 3 or more Scatters pay from the Scatter paytable and trigger Free Spins.
- Scatter currently has weight 5 in the 1000-point symbol distribution. The points were removed from high-frequency normal symbols.
- Free Spins resolve as separate 7×7 cascade rounds with `source: "free_spins"`.

Development Scatter paytable:

- 3 Scatters: 2× and 8 Free Spins
- 4 Scatters: 10× and 10 Free Spins
- 5 Scatters: 50× and 12 Free Spins
- 6 Scatters: 200× and 15 Free Spins
- 7 Scatters: 1000× and 20 Free Spins

## Reference calibration

A 150,000-spin local reference simulation mirroring the current v0.2 rules produced:

- Base RTP with v0.2 weights but specials disabled: **66.5416%**
- RTP with Wild/Bomb/Multiplier enabled: **78.3867%**
- Increment from the special layer in that run: **+11.8451 percentage points**
- Hit rate with specials: **22.8233%**
- Average cascades/spin with specials: **0.25896**
- Spins using at least one Wild in a winning cluster: **2.7013%**
- Bomb activations per spin: **0.07692**
- Multiplier activations per spin: **0.00585**

A separate 50,000-spin detail run measured approximately **6.38% of spins with at least one Bomb activation** and **0.63% with at least one Multiplier activation**.

These values are development calibration results. Production probabilities require the larger 1M/10M/100M simulation sequence in 5DU-47 and final verification in 5DU-56.
