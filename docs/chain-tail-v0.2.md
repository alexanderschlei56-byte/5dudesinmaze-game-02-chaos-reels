# CHAOS REELS — Chain & Tail Risk v0.2

## Chain multipliers

The cascade multiplier remains intentionally bounded:

- Cascade 1: 1.00×
- Cascade 2: 1.25×
- Cascade 3: 1.50×
- Cascade 4: 2.00×
- Cascade 5: 3.00×
- Cascade 6+: 5.00×
- Cascade 7+: additionally raises the CHAOS threshold flag

The multiplier applies only to the current cascade payout. It is never applied retroactively to earlier wins in the spin.

## v0.2 reference calibration

A 150,000-spin local reference simulation mirroring the current v0.2 engine rules produced the following pre-Chaos cascade distribution with Wild/Bomb/Multiplier enabled:

| Cascades | Spins | Rate |
|---:|---:|---:|
| 0 | 115,765 | 77.1767% |
| 1 | 30,133 | 20.0887% |
| 2 | 3,656 | 2.4373% |
| 3 | 392 | 0.2613% |
| 4 | 49 | 0.0327% |
| 5 | 3 | 0.0020% |
| 6 | 2 | 0.0013% |
| 7+ | 0 | <0.0007% observed |

Average cascades per spin: **0.25896**.

This confirms that Chain 7+ is an extreme alternative CHAOS trigger, not the primary source of Chaos events. The Chaos Meter introduced in 5DU-46 must carry the intended ~1/80–120 Chaos frequency.

## Payout tail

Same reference run:

- RTP before Chaos/CORE/RUN: **78.3867%**
- Hit rate: **22.8233%**
- ≥10×: **0.8800%**
- ≥25×: **0.0673%**
- ≥50×: **0.0107%**
- ≥100×: **0.0007%**
- Maximum observed: **128.60×**

These are development calibration values, not certified production probabilities. Large-sample validation remains part of 5DU-47 and 5DU-56.
