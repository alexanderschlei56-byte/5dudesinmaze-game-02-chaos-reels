# CHAOS REELS release audit

## Math and publication

The documented 100M baseline measured 96.010970% RTP before Scatter and Free Spins were enabled. GitHub PR #37 enabled Scatter weight 5, with three or more Scatters awarding a direct win and Free Spins. The current paytable and 10,000× cap come from the same configuration as the TypeScript Math engine.

The current Math keeps outcome calculation independent of whether board details are included in the result. The regression `chaos-reels-post-scatter-boards-241309` covers Scatter Free Spins followed by CHAOS CORE. Both output modes now pay 125.0702×. The full recorded outcome matched the preceding implementation for this regression and 10,000 additional deterministic seeds.

The post-fix, pre-calibration 100M sample measured **92.922169% raw RTP** with a 95% interval of **92.802493%–93.041844%**. The 96.00% target falls outside the interval. The raw hit rate was 22.102346%. Base cascades averaged 0.24978238 per paid spin, Scatter triggered in 0.141624% of paid spins and one outcome reached the 10,000× cap. The historical pre-Scatter sample reached 96.010970%.

The 100 uniquely seeded one-million-round jobs all completed simulation at commit `bb6ed9ea009b05163b4075942f7f25df0bffe995`. GitHub rejected artifact uploads on storage quota. The report was reconstructed from all 100 job logs and passed through the existing `simulations/aggregate.mjs`. [Math Validation run](https://github.com/alexanderschlei56-byte/5dudesinmaze-game-02-chaos-reels/actions/runs/46177599696)

Stake Math SDK checks cover the pinned upstream tests and example book generation on Python 3.12 and 3.13. The ordered Book v2 pipeline records authoritative boards for zero-win base and feature rounds and preserves the order of repeated or nested features. The encoder validates each generated Book through the production decoder. The package writer produces the Studio index, lookup CSV and compressed Books. A fixture export has passed the pinned SDK's format and payout-parity checks. [Book v2 contract and export commands](stake-event-contract-v2.md)

The approved settlement rule rounds the capped cumulative raw payout to the nearest 0.10× of the base bet, with exact halfway values rounded up. The reproduced 1.286× payout settles at 1.30× and exports as `130` in Book and lookup-table units. Operator staging must exercise wallet play, active-round resume, settlement and public replay using the final release Books. [Book v2 settlement contract](stake-event-contract-v2.md#approved-payout-settlement)

On a paired one-million-spin sample using `chaos-reels-release-calibration-independent-v1`, the approved rule yielded 93.742950% settled RTP from 93.828672% raw RTP. The measured settlement effect was −0.085722 percentage points. Using the measured effect with the 100M raw baseline gives an estimated 92.836447% settled RTP for the current configuration. This estimate is a calibration diagnostic. The paid hit rate in the paired sample was 22.1633%. New simulation reports include `summary.stakeSettlement` with settled RTP, paid hit rate and cap hits. Aggregates from multiple settled chunks also report the empirical 95% RTP interval.

### Calibration diagnostic

An independent matched 1M sample tested two isolated parameter changes with nearest-tenth settlement. Each estimate below combines the paired change with the audited 100M baseline. The uncertainty is a 95% margin in percentage points.

| Scratch parameter | Estimated settled RTP | Effect |
| --- | ---: | --- |
| `BASE_PAYOUT_SCALE` 12.86 → 13.2875 | 95.9873% ± 0.1246 | Changes the cluster paytable and all cluster-based feature awards |
| `CHAOS_EVENT_PAYOUT_SCALE` 10.56 → 15.00 | 96.0523% ± 0.2987 | Preserves the cluster paytable. Wins of at least 250× increased from 61 to 110 in the paired sample. |

The approved rounding rule can add at most 0.05× per outcome with a nonzero raw payout, an increase of at most 1.105117 percentage points at the observed raw hit rate. The raw RTP gap to 96.00% is 3.077831 percentage points. After calibration, a fresh release-scale check must verify settled RTP, paid hit rate, volatility and the 10,000× cap.

### v0.3.1 release candidate

Math v0.3.1 sets `CHAOS_EVENT_PAYOUT_SCALE` to 15.00. This is the isolated calibration knob used to preserve the cluster paytable and feature trigger rates. It increases Chaos Event payouts, including Overcharge and Chaos Events nested under CHAOS CORE. Validation uses the independent `chaos-reels-settled-100m-v3-0..99` seed set and records the settled RTP interval, paid win bands and natural maximum-win occurrences. The weighted release LUT and its associated Books require their own validation.

The 100M check reported 95.8795023% settled RTP with a 95% interval of 95.7630126%–95.9959920%. The paid hit rate was 22.103585%. Paid wins of at least 250× occurred in 0.009216% of spins. One paid outcome reached 10,000× at seed `chaos-reels-settled-100m-v3-33:475689`. [v0.3.1 validation jobs](https://github.com/alexanderschlei56-byte/5dudesinmaze-game-02-chaos-reels/actions/runs/46190443401)

### v0.3.2 correction

The interval at scale 15.00 ended 0.004008 percentage points below the target. Applying the paired estimate of about 0.724 percentage points per event-scale unit gives an isolated correction of 0.17, to scale **15.17**. The independent holdout uses `chaos-reels-settled-100m-v4-0..99` under the same settlement rule, cluster paytable, cap and feature trigger parameters.

The 100M holdout reported **96.0975893% settled RTP** with a 95% interval of **95.9731241%–96.2220545%**, which includes the 96.00% target. Raw RTP was 96.1836127%, paid hit rate was 22.104707%, and paid wins of 250× or more occurred in 0.009411% of rounds. The highest paid result in that holdout was 7,821.30×. The runner finished every simulation chunk. Artifact uploads failed at the repository storage quota, so the aggregate was regenerated from all 100 job logs. [v0.3.2 validation jobs](https://github.com/alexanderschlei56-byte/5dudesinmaze-game-02-chaos-reels/actions/runs/46191427719)

The earlier 100M candidate sample contributed separate evidence for the cap. Its one candidate chunk, `chaos-reels-settled-100m-v3-33`, was replayed in full on v0.3.2 and reproduced the naturally generated 10,000× outcome. The largest raw payout across the other 99 earlier chunks was 7,749.0502×. Multiplying that upper bound by the largest possible increase, 15.17 / 15.00, bounds their current payouts below the 9,999.95× settlement cutoff. Each changed payout component scales linearly, and the cap is the only payout-dependent stop. The natural sample has one cap hit across the two distinct 100M seed sets. Studio's published guidance typically expects max wins more often than once per 10 million rounds, depending on the payout. [Stake Math requirements](https://github.com/engineio/docs/blob/main/src/routes/docs/approval/math-requirements/%2Bpage.svx)

### v0.3.2 initial Studio bundle

The independent million-seed pool `chaos-reels-release-base-v1` plus the recorded cap seed yields **1,000,001 BASE Books** with **2,336,219 events**. The release lookup table settles at **96.00% RTP** (96.00000000639216% before display rounding), with **22.041477%** paid hit rate and a **10,000×** maximum. The cap has one positive-weight Book and an exact table probability of `50 / 10,012,260,416`. The shared paytable is unchanged. Ordinary paid Books have a uniform relative weight. Losing Book weights supply the final RTP adjustment. [Export commands and cap evidence](stake-event-contract-v2.md#export-and-checks)

The pinned Stake Math SDK checked every Book against its lookup-table payout, with no volatility guardrail violations. The paired production frontend shows 96.00% only for jurisdictions that permit RTP disclosure. Browser coverage exercises the v2 settlement display before the first bet, precise sub-cent wallet and replay values, replay repeats, and historical v1 replay. Studio upload and verification of the operator wallet, reconnect, settlement and public replay remain pending.

### v0.3.2 Studio bundle revision 2

Eight chunks could have a current settled payout of at least 5,000×. The screening used a conservative raw cutoff of 4,999.94× to account for settlement precision. The earlier pool uses that cutoff divided by the maximum 15.17 / 15.00 increase. The raw payout bounds on the other chunks were 4,823.19× for the earlier pool and 4,880.50× for the holdout. Replaying all eight million-round chunks on v0.3.2 found seven upper-tail wins from 5,123.70× to 7,836.80× plus the recorded 10,000× cap. The exact seeds and payouts are [recorded with the source runs](../publishing/validation/base-v0.3.2-cap-evidence.json).

The release assigns the eight Books a common weight, preserving their relative representation in the audited upper tail. It targets max-win odds of at least 1 in 9,000,000, with the total loss weight chosen to make weighted RTP exactly 96.00%. The 1,000,008-Book table gives a max-win probability of `107,520 / 967,405,462,400`, about **1 in 8,997,447**, and a paid hit rate of **21.899655%**. This is the published table distribution. The natural sample and its estimates remain recorded separately. Math v0.3.2, the cluster paytable, the round settlement rule and the cap remain in force. The package writer checks RTP and rejects max-win odds at or below 1 in 10,000,000.

## Client and assets

The production build requires a Stake launch or an anonymous public replay launch. Its normal entry point excludes the deterministic sandbox transport. A lost play response holds the round and requires reauthentication. The client restores any committed round before enabling another spin. It validates RGS and Book multiplier units and checks the final payout against the shared Math cap before playback.

Approved PNG source artwork is retained byte for byte under `assets/production-source/`. Runtime WebP encodes preserve source dimensions and alpha. The client resolves runtime artwork from the Studio version directory. Feature VFX uses bounded particles and has reduced-motion variants. Audio includes persisted master, music and SFX levels, game-state-driven layers and an explicit voice limit.

Playwright checks exercise wallet and replay behavior using deterministic server fixtures. Physical-device framerate, touch handling and listening tests still require the real-device matrix in `qa/manual-device-playtest.md`.
