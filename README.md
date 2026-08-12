# CHAOS REELS

Game #2 by **5DUDESinMAZE**.

**Tagline:** SPIN. MATCH. BREAK EVERYTHING.

CHAOS REELS is a 7×7 cluster/cascade casino-game concept built around connected-symbol matches, cascading chains, a Chaos Meter, Chaos Events, the rare CHAOS CORE signature event, and the CHAOS RUN bonus mode.

## Current development targets

- 7×7 Cluster Pays board
- Minimum cluster: 5 orthogonally connected matching symbols
- Cascades / chains
- Chain multipliers
- Wild / Bomb / Multiplier special layer
- Chaos Meter + Chaos Events
- CHAOS CORE
- CHAOS RUN
- Target RTP: 96% (development target; subject to simulation and validation)
- Target volatility: Medium/High
- Max Win target: 10,000×
- Deterministic server-side outcomes and replayability

## Math status

Current math package: **v0.2.0**.

Implemented:

- deterministic RNG abstraction
- 7×7 board generation
- orthogonal 5+ cluster detection
- deterministic highest-value Wild assignment
- simultaneous removal, gravity and refill
- bounded chain multipliers
- Bomb 3×3 opportunity removal
- Bomb-hit Multiplier activation
- 10,000× hard cap
- simulation metrics for RTP, hit rate, chain distribution and payout tail

Current pre-Chaos reference calibration is approximately **78–79% RTP**. Chaos Meter, Chaos Events, CHAOS CORE and CHAOS RUN are intentionally not included yet and receive their own measurable RTP budgets.

## Repository structure

- `math/` — game math, RNG/outcome logic, cluster detection, cascades, features
- `frontend/` — Stake Engine frontend / PixiJS game client
- `assets/` — source art, exported game assets, audio and VFX references
- `docs/` — GDD, outcome specification, rules and technical documentation
- `simulations/` — simulation runners, reports and balancing outputs
- `publishing/` — release/publish configuration and final build documentation

## Development principle

The math engine determines the complete game result. The frontend only presents the deterministic outcome; animations must never decide wins or losses.

## Status

Math & balancing phase — v0.2 special-symbol layer implemented; Chaos math is next.
