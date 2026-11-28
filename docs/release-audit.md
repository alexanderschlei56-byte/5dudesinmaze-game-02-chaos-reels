# CHAOS REELS release audit

## Math and publication

The documented 100M baseline measured 96.010970% RTP before Scatter and Free Spins were enabled. GitHub PR #37 enabled Scatter weight 5, with three or more Scatters awarding a direct win and Free Spins. The current paytable and 10,000× cap come from the same configuration as the TypeScript Math engine.

The current Math keeps outcome calculation independent of whether board details are included in the result. The regression `chaos-reels-post-scatter-boards-241309` covers Scatter Free Spins followed by CHAOS CORE. Both output modes now pay 125.0702×. The full recorded outcome matched the preceding implementation for this regression and 10,000 additional deterministic seeds.

The post-fix 100M sample measured **92.922169% RTP** with a 95% interval of **92.802493%–93.041844%**. The 96.00% target falls outside the interval. Hit rate was 22.102346%, base cascades averaged 0.24978238 per paid spin, Scatter triggered in 0.141624% of paid spins and one outcome reached the 10,000× cap. The historical pre-Scatter sample reached 96.010970%. The UI omits RTP pending validation of the release math. No weights, payout scales or feature probabilities changed in this pass.

The 100 uniquely seeded one-million-round jobs all completed simulation at commit `bb6ed9ea009b05163b4075942f7f25df0bffe995`. GitHub rejected artifact uploads on storage quota. The report was reconstructed from all 100 job logs and passed through the existing `simulations/aggregate.mjs`. [Math Validation run](https://github.com/alexanderschlei56-byte/5dudesinmaze-game-02-chaos-reels/actions/runs/46177599696)

Stake Math SDK checks cover the pinned upstream tests and example book generation on Python 3.12 and 3.13. The ordered Book v2 pipeline records authoritative boards for zero-win base and feature rounds and preserves the order of repeated or nested features. The encoder validates each generated Book through the production decoder. The package writer produces the Studio index, lookup CSV and compressed Books. A fixture export has passed the pinned SDK's format and payout-parity checks. [Book v2 contract and export commands](stake-event-contract-v2.md)

The pinned SDK requires 0.10× increments and rejects LUT payout `129` for the reproduced 1.286× award. The producer requires an explicit settlement policy and approved seed weights. The release rounding rule, calibrated Math and weighted release-Book validation remain open. Operator staging must exercise wallet play, active-round resume, settlement and public replay using those release Books.

### Calibration diagnostic

An independent matched 1M sample tested two isolated parameter changes and a test-only nearest-tenth policy. Each estimate below combines the paired change with the audited 100M baseline. The uncertainty is a 95% margin in percentage points. The repository Math retains the current parameter values.

| Scratch parameter | Estimated settled RTP | Effect |
| --- | ---: | --- |
| `BASE_PAYOUT_SCALE` 12.86 → 13.2875 | 95.9873% ± 0.1246 | Changes the cluster paytable and all cluster-based feature awards |
| `CHAOS_EVENT_PAYOUT_SCALE` 10.56 → 15.00 | 96.0523% ± 0.2987 | Preserves the cluster paytable. Wins of at least 250× increased from 61 to 110 in the paired sample. |

Rounding up to the next 0.10× can add less than 0.10× per winning outcome. At the observed 22.102346% hit rate, that could add less than 2.210235 percentage points. The gap to 96.00% is 3.077831 percentage points. The selected calibration needs a fresh release-scale check of paid RTP, hit rate, volatility and the 10,000× cap after settlement.

## Client and assets

The production build requires a Stake launch or an anonymous public replay launch. Its normal entry point excludes the deterministic sandbox transport. A lost play response holds the round and requires reauthentication. The client restores any committed round before enabling another spin. It validates RGS and Book multiplier units and checks the final payout against the shared Math cap before playback.

Approved PNG source artwork is retained byte for byte under `assets/production-source/`. Runtime WebP encodes preserve source dimensions and alpha. The client resolves runtime artwork from the Studio version directory. Feature VFX uses bounded particles and has reduced-motion variants. Audio includes persisted master, music and SFX levels, game-state-driven layers and an explicit voice limit.

Playwright checks exercise wallet and replay behavior using deterministic server fixtures. Physical-device framerate, touch handling and listening tests still require the real-device matrix in `qa/manual-device-playtest.md`.
