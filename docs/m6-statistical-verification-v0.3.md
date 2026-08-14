# CHAOS REELS — M6 Statistical Verification v0.3

Linear: **5DU-56**  
Status: **PASS**  
Math version: **0.3.0**

## Scope

This M6 gate verifies the frozen v0.3 development math against the documented release targets using the existing final independent **100,000,000 paid-spin** validation sample.

A fresh 100M rerun is intentionally not performed: a repository diff from the final 100M gate commit to the current `main` shows only frontend/audio changes and **no changes under `math/**` or `simulations/**`**. Therefore the existing deterministic 100M result remains the applicable statistical evidence.

Primary evidence:

- `docs/math-validation-v0.3-100m.md`
- `docs/data/v0.3-100m-v2-summary.json`
- seed set `chaos-reels-100m-v2-0..99`

## Target verification

| Metric | Target | Measured | Result |
| --- | ---: | ---: | --- |
| RTP | 96.00% | **96.010970%** | PASS |
| 95% RTP interval | contains 96.00% | **95.891726%–96.130214%** | PASS |
| Hit frequency | 22–28% | **22.659276%** | PASS |
| Average cascades / paid spin | 0.25–0.45 | **0.25851012** | PASS |
| Chaos frequency | 1 / 80–120 | **1 / 105.01** | PASS |
| CHAOS RUN frequency | 1 / 200–300 | **1 / 245.79** | PASS |
| CHAOS CORE frequency | 1 / 750–1,500 | **1 / 796.10** | PASS |
| Hard max win | 10,000× | **10,000× observed** | PASS |

Average payout on a winning spin is **4.23716×**. The measured losing-spin rate is **77.340724%**.

## RTP composition

- Base + normal specials: **78.408009%**
- Chaos Events: **7.712441%**
- CHAOS RUN: **7.792022%**
- CHAOS CORE: **2.098503%**
- Total: **96.010970%**

These components are diagnostic accounting only and are not player-selectable RTP modes.

## Payout distribution and tail risk

Observed rates and corresponding counts in the 100M sample:

| Win band | Rate | Count / 100M |
| --- | ---: | ---: |
| ≥10× | 1.198713% | 1,198,713 |
| ≥25× | 0.308800% | 308,800 |
| ≥50× | 0.135680% | 135,680 |
| ≥100× | 0.046142% | 46,142 |
| ≥250× | 0.005948% | 5,948 |
| ≥500× | 0.001042% | 1,042 |
| ≥1,000× | 0.000207% | 207 |
| ≥5,000× | 0.000004% | 4 |
| ≥10,000× | 0.000001% | 1 |

Maximum observed win: **10,000×**.  
Max-win-cap hits: **1 / 100,000,000 paid spins**.

This supports the intended Medium/High volatility profile: wins occur on roughly 22.66% of paid spins, the average winning spin is several times bet, and a measurable but very sparse tail extends into 100×–10,000× outcomes.

The project does not currently define a single certification volatility index or standard-deviation target, so no unsupported scalar volatility score is invented here.

## Feature counts in the 100M sample

- Winning paid spins: **22,659,276**
- Losing paid spins: **77,340,724**
- Chaos threshold reached: **952,324**
- CHAOS RUN: **406,859**
- CHAOS CORE: **125,613**

## Win/loss streak risk

The stored 100M aggregate consists of independent deterministic chunks and does not preserve one continuous ordered list of all 100M spin outcomes. Therefore this report does **not** claim fabricated observed longest streaks.

For QA risk planning, streak likelihood is estimated with a Bernoulli independence approximation using the measured hit rate `p = 0.22659276` and loss rate `q = 0.77340724`.

Approximate loss-streak risk across 100M paid spins:

| Consecutive losses | Expected occurrences | Approx. probability of at least one |
| --- | ---: | ---: |
| ≥50 | 59.66 | ~100% |
| ≥60 | 4.57 | 98.96% |
| ≥66 | 0.98 | 62.38% |
| ≥70 | 0.35 | 29.52% |
| ≥80 | 0.027 | 2.64% |

Approximate win-streak risk:

| Consecutive winning spins | Expected occurrences | Approx. probability of at least one |
| --- | ---: | ---: |
| ≥8 | 537.50 | ~100% |
| ≥10 | 27.60 | ~100% |
| ≥12 | 1.42 | 75.76% |
| ≥14 | 0.073 | 7.02% |
| ≥16 | 0.0037 | 0.37% |

These streak figures are **diagnostic approximations**, not substitutes for ordered certification telemetry. If a regulator or platform requires measured longest streaks, the simulator should add ordered streak counters and run a fresh documented large sample.

## Max-win and cap behavior

The final 100M sample naturally produced exactly one 10,000× result. Separate deterministic edge-case tests also verify the hard-cap invariant. The cap therefore behaves as specified without evidence of overshoot.

## M6 decision

**PASS — no math recalibration is required.**

v0.3 remains frozen at:

- Target RTP: **96.00%**
- Measured RTP: **96.010970%**
- Base payout scale: **12.86**
- Chaos Event payout scale: **10.56**
- CHAOS RUN payout scale: **5.5**
- Max win: **10,000×**

Any later change to symbol weights, paytable values, feature probabilities, payout scales, cap behavior or RNG/outcome resolution invalidates this gate and requires a fresh large-sample verification.

Machine-readable M6 summary: `docs/data/m6-statistical-verification-v0.3.json`.
