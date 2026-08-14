# CHAOS REELS — Real-device & Human Playtest Sign-off

Linear: **5DU-58**  
Status: **PENDING MANUAL EXECUTION**

This checklist is the final manual complement to the automated Playwright browser/emulation gate. Headless browser emulation is useful QA evidence, but it is not represented as a substitute for real iOS/Android hardware or a human comprehension playtest.

The CI gate records `requestAnimationFrame` diagnostics, but GitHub's headless Linux runner uses software rendering and is therefore not treated as authoritative device FPS. **Real-device frame rate is a required manual sign-off item.**

## Minimum real-device matrix

- iPhone-class device — Safari, portrait + landscape
- Android mid-range device — Chrome, portrait + landscape
- Desktop macOS — Safari + Chrome
- Desktop Windows — Chrome + Firefox or Edge

Record exact device, OS and browser versions when executing the sign-off.

## Per-device functional run

1. Launch the production/static build and verify no blank frame or bootstrap error.
2. Verify the full 7×7 board is visible without page scrolling or clipping.
3. Verify Chaos Meter, Balance, Bet, Win and Spin remain legible.
4. Run at least 20 deterministic DEV/RGS test spins or approved staging spins.
5. Confirm Drop → Match → Explosion → Gravity → Refill is visually readable.
6. Confirm Chain feedback does not cover winning cells.
7. Confirm Chaos Event overlays do not hide the board for longer than their intended short presentation.
8. Confirm CHAOS CORE / CHAOS RUN staging remains readable when a deterministic QA fixture is used.
9. Toggle sound off/on and verify immediate mute behavior.
10. Toggle FAST where jurisdiction permits and verify only presentation speed changes.
11. Open INFO → RULES / PAYS / SETTINGS / REPLAY and verify each section can be read and dismissed.
12. Rotate portrait ↔ landscape on mobile and verify controls remain reachable.
13. Background/resume the browser during an active QA round and verify no second outcome is created.
14. Verify touch/click controls do not require repeated taps.
15. Verify no visible persistent slowdown, runaway particle accumulation or browser reload after repeated spins.
16. Measure rendering during an active cascade/feature sequence with the platform's browser/device profiler where available. **Flag sustained rendering below 30 FPS or repeated frame times above 50 ms for review.** Record the measured value instead of substituting headless-CI FPS.

## Human rule-comprehension check

Without coaching beyond the visible game UI, ask the tester to answer:

- What creates a win?
- What happens after winning symbols disappear?
- What does the Chain multiplier do?
- What does the Chaos Meter do?
- Are Wild/Bomb/Multiplier effects understandable?
- Is CHAOS RUN distinguishable from a normal cascade sequence?
- Can the tester find RTP, max win and paytable information?

Pass criterion: the tester can answer the core win/cascade/Chain questions correctly from the UI and can locate the rules/paytable without assistance.

## Timing / visual comfort

Collect subjective 1–5 scores for:

- Board readability
- Cascade readability
- VFX clarity
- UI control clarity
- Information-menu clarity
- Audio balance
- Overall pacing

Flag any score ≤2 for review. Do not lengthen result timing solely to increase suspense.

## Sign-off record

| Device / browser | Orientation | 20+ spin run | Measured FPS / frame time | Rules understood | Performance acceptable | Issues | Pass |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Pending | — | — | — | — | — | — | — |

5DU-58 must remain **In Progress** until this table has real execution evidence or an equivalent documented external-device test report.
