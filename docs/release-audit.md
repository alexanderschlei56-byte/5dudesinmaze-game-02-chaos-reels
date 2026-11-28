# CHAOS REELS release audit

## Math and publication

The documented 100M baseline measured 96.010970% RTP before Scatter and Free Spins were enabled. GitHub PR #37 enabled Scatter weight 5, with three or more Scatters awarding a direct win and Free Spins. The current paytable and 10,000× cap come from the same configuration as the TypeScript Math engine.

The current Math keeps outcome calculation independent of whether board details are included in the result. The regression `chaos-reels-post-scatter-boards-241309` covers Scatter Free Spins followed by CHAOS CORE. Both output modes now pay 125.0702×. The full recorded outcome matched the preceding implementation for this regression and 10,000 additional deterministic seeds.

A post-fix one-million-round diagnostic measured 94.333500% RTP, 22.1426% hit rate, 0.25021 base cascades per paid spin and 1,385 Scatter triggers. The largest observed win was 1,286×. This sample is pending release-scale verification against the 96.00% target. The UI omits RTP while the current math is being verified. No weights, payout scales or feature probabilities were changed in this pass.

Stake Math SDK checks cover the pinned upstream tests and example book generation on Python 3.12 and 3.13. CHAOS REELS still needs its own export and validation of the Studio index, lookup CSV and compressed Books. That export must include complete authoritative boards for zero-win base and feature rounds and preserve the order of repeated or nested features. The pinned SDK rejects LUT payout `129` for the reproduced 1.286× award because it requires 0.10× increments. Confirm the payout precision with Studio before changing real payouts, then verify the weighted Books at that precision. Operator staging must exercise wallet play, active-round resume, settlement and public replay using the actual exported Books.

## Client and assets

The production build requires a Stake launch or an anonymous public replay launch. Its normal entry point excludes the deterministic sandbox transport. A lost play response holds the round and requires reauthentication. The client restores any committed round before enabling another spin. It validates RGS and Book multiplier units and checks the final payout against the shared Math cap before playback.

Approved PNG source artwork is retained byte for byte under `assets/production-source/`. Runtime WebP encodes preserve source dimensions and alpha. The client resolves runtime artwork from the Studio version directory. Feature VFX uses bounded particles and has reduced-motion variants. Audio includes persisted master, music and SFX levels, game-state-driven layers and an explicit voice limit.

Playwright checks exercise wallet and replay behavior using deterministic server fixtures. Physical-device framerate, touch handling and listening tests still require the real-device matrix in `qa/manual-device-playtest.md`.
