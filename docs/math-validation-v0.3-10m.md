# CHAOS REELS — Math Validation v0.3 / 10M Freeze

Status: development math freeze after independent large-sample calibration. Final certification-scale verification remains pending.

## Frozen v0.3 calibration

- Base payout scale: **12.86**
- Chaos Event payout scale: **10.4**
- CHAOS RUN payout scale: **5.5**
- Chaos Meter threshold: **100**
- CHAOS RUN trigger after Chaos: **42%**
- CHAOS CORE trigger: **1 / 800**
- Hard Max Win: **10,000×**
- Target RTP: **96.00%**

The 10.4 event scale is intentionally rounded. We do not tune further against individual seeds because feature payouts have visible tail variance.

## Final independent v4 validation

Sample: **10,000,000 paid spins**, executed as ten independent deterministic 1M chunks using seed prefixes `chaos-reels-10m-v4-00` through `chaos-reels-10m-v4-09`.

### Aggregate

- RTP: **95.814074%**
- Difference to 96.00% target: **-0.185926 percentage points**
- Chunk RTP sample standard deviation: **0.554310 percentage points**
- Hit rate: **22.66511%**
- Average base cascades/spin: **0.2585409**
- Average winning-spin payout: **4.22738×**
- Maximum observed win: **5,085.81×**

Given the observed chunk variance, the 96% design target is consistent with this sample. No additional small-sample retuning is justified at this stage.

## Feature frequencies

- Chaos: **0.94859%** ≈ **1 / 105.42 spins**
- CHAOS RUN: **0.40515%** ≈ **1 / 246.82 spins**
- CHAOS CORE: **0.12295%** ≈ **1 / 813.34 spins**

All three frequencies remain inside the development target ranges.

## RTP components

- Base + normal specials: **78.39777%**
- Chaos Events: **7.77888%**
- CHAOS RUN: **7.65949%**
- CHAOS CORE: **1.97793%**
- Total: **95.81407%**

The component split is diagnostic. It does not represent separately selectable player modes.

## Payout tail

- ≥10×: **1.19632%**
- ≥25×: **0.30851%**
- ≥50×: **0.13393%**
- ≥100×: **0.04472%**
- ≥250×: **0.00574%**
- ≥500×: **0.00102%**
- ≥1000×: **0.00019%**
- Maximum observed: **5,085.81×**

No 10,000× cap hit occurred in this 10M sample.

## Calibration history

Large-sample calibration showed why a single 1M seed must not be used as the final tuning source:

- Scale 9.2, first 10M seed set: **94.6175%**
- Scale 11.1, same 10M calibration set: **96.0691%**
- Scale 11.1, independent 10M seed set: **96.3562%**
- Scale 10.8, independent v3 10M seed set: **96.3295%**
- Scale 10.4, independent v4 10M seed set: **95.8141%**

The v0.3 scale is frozen at **10.4** rather than chasing the last few tenths of a percentage point across noisy feature tails.

## Next validation gate

Before production math/certification is frozen:

1. Run **100M spins** using many independent chunks.
2. Re-check overall RTP confidence interval and component stability.
3. Re-check 100× / 250× / 500× / 1000× / 5000× / 10,000× tail frequencies.
4. Verify Max-Win cap behavior explicitly with deterministic edge-case tests.
5. Only change a payout scale again if the 100M aggregate provides statistically meaningful evidence of bias.

Raw aggregate: `simulations/results/v0.3-10m-v4.json`.
