# CHAOS REELS — Math Validation v0.3

Status: 1,000,000-spin development validation complete. 10M and 100M validation remain open in 5DU-47 / 5DU-56.

## Frozen v0.3 calibration inputs

- Base payout scale: **12.86**
- Chaos Meter threshold: **100**
- Chaos Event payout scale: **9.2**
- CHAOS RUN trigger after Chaos: **42%**
- CHAOS RUN payout scale: **5.5**
- CHAOS CORE trigger: **1 / 800**
- Hard Max Win: **10,000×**

## 1,000,000-spin result

Seed prefix: `chaos-reels-ci-1m`

- RTP: **96.011406%**
- Hit rate: **22.6541%**
- Average base cascades/spin: **0.258788**
- Average win on winning spin: **4.23815×**
- Chaos trigger rate: **0.9545%** ≈ **1 / 104.77**
- CHAOS RUN rate: **0.4153%** ≈ **1 / 240.79**
- CHAOS CORE rate: **0.1230%** ≈ **1 / 813.01**
- Max observed win: **1,215.38×**

All three feature frequencies are inside the v0.3 development targets.

## RTP components

- Base + normal special-symbol engine: **78.64968%**
- Chaos Events: **7.04788%**
- CHAOS RUN: **8.46686%**
- CHAOS CORE: **1.84699%**
- Total: **96.01141%**

This separation is intentional: future tuning should change the smallest possible isolated parameter rather than modifying board probabilities and feature frequencies at the same time.

## Payout tail

- ≥1×: **22.6541%**
- ≥10×: **1.2146%**
- ≥25×: **0.3037%**
- ≥50×: **0.1336%**
- ≥100×: **0.0464%**
- ≥250×: **0.0057%**
- ≥500×: **0.0011%**
- ≥1,000×: **0.0002%**

Observed max in this sample: **1,215.38×**. The hard 10,000× ceiling is implemented but is expected to be much rarer than a 1M sample can establish.

## Cascade distribution

| Cascades | Spins | Rate |
|---:|---:|---:|
| 0 | 774,098 | 77.4098% |
| 1 | 196,903 | 19.6903% |
| 2 | 25,533 | 2.5533% |
| 3 | 3,095 | 0.3095% |
| 4 | 325 | 0.0325% |
| 5 | 42 | 0.0042% |
| 6 | 4 | 0.0004% |
| 7+ | 0 | not observed |

Chain 7+ therefore remains an extreme alternate trigger. The Chaos Meter is correctly carrying the intended Chaos frequency.

## Chaos event counts

- Nuke: 2,958
- Mutation: 2,196
- Gravity Flip: 1,856
- Chaos Swap: 1,524
- Chain Reactor: 1,016
- Overcharge: 483

The observed mix is consistent with the configured 30/22/18/15/10/5 relative weights at this sample size.

## CHAOS CORE counts

- Wild Burst: 571
- Board Rebuild: 358
- Double Chaos: 244
- CHAOS RUN: 57

Total CORE triggers: 1,230.

## Earlier tuning checkpoints

The first real 100k TypeScript-engine run with Chaos Event scale 10.0 measured **96.8955% RTP**.

Reducing the event scale to 8.9 measured **95.9759% RTP** on 100k, then **95.7712% RTP** on 1M.

Raising only the isolated event scale to 9.2 produced **96.0114% RTP** on 1M while preserving the same board rules and trigger frequencies. This is the current v0.3 calibration.

## Next validation

5DU-47 remains open for:

1. 10,000,000-spin validation
2. variance / confidence analysis across multiple seed prefixes
3. Max-Win and extreme-tail monitoring
4. parameter adjustment only if the larger samples materially move RTP or frequency targets
5. final 100,000,000-spin validation before release math is frozen

Raw summary: `simulations/results/v0.3-1m.json`.
