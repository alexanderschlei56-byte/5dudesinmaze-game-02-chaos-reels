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
- Target RTP: 96%
- Target volatility: Medium/High
- Max Win: 10,000×
- Deterministic server-side outcomes and replayability

## Math status

The historical **v0.3** baseline passed independent 100M verification before Scatter and Free Spins were enabled. The current branch requires a new release verification.

Final 100M v2 reference:

- measured RTP: **96.010970%**
- target RTP: **96.00%**
- hit rate: **22.659276%**
- Chaos: **~1 / 105.01 paid spins**
- CHAOS RUN: **~1 / 245.79 paid spins**
- CHAOS CORE: **~1 / 796.10 paid spins**
- hard Max Win: **10,000×**

The math package owns board generation, clusters, cascades, Wild/Bomb/Multiplier rules, Chaos Meter, Chaos Events, CHAOS RUN, CHAOS CORE, payout calculation and the max-win cap. Frontend code must never recalculate or reinterpret the outcome.

See `docs/math-validation-v0.3-100m.md` for the historical sample and `docs/release-audit.md` for current evidence and publishing gates.

## Frontend status

Frontend stack for the Stake Engine v1 client:

- **Svelte 5**
- **PixiJS 8**
- **TypeScript**
- **Vite static build**

The client renders supplied Books through the PixiJS board and supports Stake launches, active-round resume and public bet replay. `frontend/README.md` documents the launch modes and checks.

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

**Release verification pending.** See the release audit for the current math, staging and device acceptance gates.
