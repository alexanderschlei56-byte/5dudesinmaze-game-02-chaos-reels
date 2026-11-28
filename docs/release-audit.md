# CHAOS REELS release audit

## Math and publication

The documented 100M baseline measured 96.010970% RTP before Scatter and Free Spins were enabled. GitHub PR #37 enabled Scatter weight 5, with three or more Scatters awarding a direct win and Free Spins. The current paytable and 10,000× cap come from the same configuration as the TypeScript Math engine.

The current Math keeps outcome calculation independent of whether board details are included in the result. The regression `chaos-reels-post-scatter-boards-241309` covers Scatter Free Spins followed by CHAOS CORE. Both output modes now pay 125.0702×. The full recorded outcome matched the preceding implementation for this regression and 10,000 additional deterministic seeds.

The post-fix 100M sample measured **92.922169% RTP** with a 95% interval of **92.802493%–93.041844%**. The 96.00% target falls outside the interval. Hit rate was 22.102346%, base cascades averaged 0.24978238 per paid spin, Scatter triggered in 0.141624% of paid spins and one outcome reached the 10,000× cap. The historical pre-Scatter sample reached 96.010970%. The UI omits RTP pending validation of the release math. No weights, payout scales or feature probabilities changed in this pass.

The 100 uniquely seeded one-million-round jobs all completed simulation at commit `bb6ed9ea009b05163b4075942f7f25df0bffe995`. GitHub rejected artifact uploads on storage quota. The report was reconstructed from all 100 job logs and passed through the existing `simulations/aggregate.mjs`. [Math Validation run](https://github.com/alexanderschlei56-byte/5dudesinmaze-game-02-chaos-reels/actions/runs/46177599696)

Stake Math SDK checks cover the pinned upstream tests and example book generation on Python 3.12 and 3.13. CHAOS REELS still needs its own export and validation of the Studio index, lookup CSV and compressed Books. That export must include complete authoritative boards for zero-win base and feature rounds and preserve the order of repeated or nested features. The pinned SDK rejects LUT payout `129` for the reproduced 1.286× award because it requires 0.10× increments. Confirm the payout precision with Studio before changing real payouts, then verify the weighted Books at that precision. Operator staging must exercise wallet play, active-round resume, settlement and public replay using the actual exported Books.

## Client and assets

The production build requires a Stake launch or an anonymous public replay launch. Its normal entry point excludes the deterministic sandbox transport. A lost play response holds the round and requires reauthentication. The client restores any committed round before enabling another spin. It validates RGS and Book multiplier units and checks the final payout against the shared Math cap before playback.

Approved PNG source artwork is retained byte for byte under `assets/production-source/`. Runtime WebP encodes preserve source dimensions and alpha. The client resolves runtime artwork from the Studio version directory. Feature VFX uses bounded particles and has reduced-motion variants. Audio includes persisted master, music and SFX levels, game-state-driven layers and an explicit voice limit.

Playwright checks exercise wallet and replay behavior using deterministic server fixtures. Physical-device framerate, touch handling and listening tests still require the real-device matrix in `qa/manual-device-playtest.md`.
