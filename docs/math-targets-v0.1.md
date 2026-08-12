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

## Layered development targets

The project is calibrated in measurable layers rather than forcing the final RTP in one step.

### v0.1 normal-cluster benchmark

The original v0.1 symbol weights treated special symbols as blockers. With chain multipliers already active, the 1,000,000-spin benchmark was:

- RTP: **56.0110%**
- Hit rate: **18.799%**
- Average cascades/spin: **0.206452**
- Average win on a winning spin: **2.97947×**
- Maximum observed win: **57.87×**

This remains a useful historical base benchmark, but it is not the final pre-Chaos RTP target.

### v0.2 pre-Chaos layer

v0.2 rebalances symbol weights and activates Wild/Bomb/Multiplier. The current reference calibration is approximately **78–79% RTP** before Chaos Meter, Chaos Events, CHAOS CORE and CHAOS RUN.

That intentionally leaves roughly **17–18 RTP percentage points** for the remaining Chaos/bonus systems on the path to the 96.00% final target.

Chain 7+ remains an extreme alternative Chaos trigger. The Chaos Meter introduced in 5DU-46 must carry the intended ~1/80–120 Chaos frequency.

## Validation ladder

1. 100k–250k spins — rapid calibration while feature rules are moving
2. 1M spins — freeze-check after each major math layer
3. 10M spins — distribution, volatility and feature-frequency tuning
4. 100M spins — final statistical validation before release math is frozen

Track RTP, hit rate, cascade distribution, feature frequencies, payout buckets, tail risk, maximum observed win and Max-Win frequency at every stage.
