# CHAOS REELS – Outcome & Math Specification v1

## Goal

The math engine generates the complete deterministic outcome of a CHAOS REELS spin. The frontend does not make random win decisions; it only presents server-generated events.

## Core parameters

- Board: 7×7
- Win condition: at least 5 matching orthogonally connected symbols
- Mechanic: Cluster Pays + Cascades
- Development RTP target: 96%
- Development volatility target: Medium/High
- Max Win target: 10,000× bet

## Base spin flow

1. Generate deterministic 7×7 board.
2. Detect all legal 5+ orthogonal clusters.
3. Calculate cluster wins.
4. Apply current cascade / chain multiplier.
5. Resolve active special symbols.
6. Remove winning / affected symbols.
7. Apply gravity.
8. Refill board deterministically.
9. Update Chaos Meter.
10. Repeat until no legal continuation remains or the Max Win cap is reached.

## Chain model – initial design values

- Chain 1: 1.00×
- Chain 2: 1.25×
- Chain 3: 1.50×
- Chain 4: 2.00×
- Chain 5: 3.00×
- Chain 6: 5.00×
- Chain 7+: CHAOS trigger candidate

The multiplier applies to the current cascade win only, not retroactively to the full spin.

## Special symbols

### Wild

Wild substitutes for regular symbols. Assignment must be deterministic and produce the highest legal payout according to the implemented evaluation rules.

### Bomb

Bomb is an opportunity mechanic rather than an automatic cash payout. Initial design: a triggered bomb removes a 3×3 area, then gravity/refill continues.

### Multiplier

A triggered multiplier modifies the current cascade result according to a weighted multiplier table. Exact weights are simulation parameters.

### Chaos

Chaos symbols contribute to Chaos Meter / Chaos event triggering according to the final math model.

## Chaos Meter

The Chaos Meter is part of the deterministic spin state. Events that may add Chaos Energy include cluster size, chains, Wilds, Bombs, Multipliers and Chaos symbols.

At the configured threshold, a server-selected deterministic Chaos Event is resolved.

## Chaos Events

Initial event set:

- Nuke
- Overcharge
- Gravity Flip
- Chain Reactor
- Mutation
- Chaos Swap

Each event must have its own expected-value contribution and measurable RTP cost.

## CHAOS CORE

CHAOS CORE is a rare signature event with deterministic weighted outcomes. Candidate outcomes include Wild Burst, Board Rebuild, combined Chaos Events and CHAOS RUN trigger.

## CHAOS RUN

Bonus mode designed as a game-run rather than fixed free spins. Exact life/level rules remain tunable, but all states and outcomes must be server-determined and replayable.

## Deterministic outcome contract

A replayable result should contain at least:

- gameId
- spinId
- serverSeed / committed seed reference
- clientSeed
- nonce
- betAmount
- initialBoard
- cascade sequence
- cluster wins
- chain level / multiplier per cascade
- special-symbol events
- Chaos Meter transitions
- Chaos Event result
- CHAOS CORE result when applicable
- CHAOS RUN result when applicable
- totalWin
- maxWinCapApplied

## Max Win

Hard cap: 10,000× bet.

When accumulated win reaches or exceeds the cap, total win is capped at 10,000× and further payout-producing resolution is stopped according to the final certified game rules.

## Simulation requirements

Progressive simulation plan:

- 1,000,000 spins for rapid tuning
- 10,000,000 spins for stable iteration
- up to 100,000,000 spins for final statistical verification

Track at minimum:

- RTP
- hit frequency
- average winning-spin payout
- average cascades / chains
- cascade distribution
- Chaos frequency
- CHAOS CORE frequency
- CHAOS RUN frequency
- payout distribution
- 10× / 50× / 100× / 500× / 1,000× / 5,000× / 10,000× frequencies
- maximum observed win
- tail risk / variance metrics

## Architecture rule

RNG / math creates the result first. Rendering, animation and audio only visualize that result and must never change win/loss outcomes.
