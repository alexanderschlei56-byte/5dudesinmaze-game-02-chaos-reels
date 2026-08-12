# CHAOS REELS

Game #2 by **5DUDESinMAZE**.

**Tagline:** SPIN. MATCH. BREAK EVERYTHING.

CHAOS REELS is a 7×7 cluster/cascade casino-game concept built around connected-symbol matches, cascading chains, a Chaos Meter, Chaos Events, the rare CHAOS CORE signature event, and the CHAOS RUN bonus mode.

## Current development targets

- 7×7 Cluster Pays board
- Minimum cluster: 5 orthogonally connected matching symbols
- Cascades / chains
- Chain multipliers
- Chaos Meter + Chaos Events
- CHAOS CORE
- CHAOS RUN
- Target RTP: 96% (development target; subject to simulation and validation)
- Target volatility: Medium/High
- Max Win target: 10,000×
- Deterministic server-side outcomes and replayability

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

Project foundation / math-design phase.
