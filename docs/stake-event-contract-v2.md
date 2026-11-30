# CHAOS REELS ordered Stake Books

Book v2 retains the v1 RGS envelope. `spin_start.contractVersion` is `"2"` and later events appear in Math execution order. Historical v1 Books still use the v1 replay path.

Base play, Free Spins, CHAOS RUN and each CHAOS CORE rebuild use their recorded initial and final boards. These snapshots are required even for sequences with zero cascades. Each `feature_start` and `feature_end` pair brackets one sequence. Repeated Chaos Events use unique phase IDs and carry their canonical `eventId`. A `chaos_core` intro with `introOnly: true` brackets a cue before nested events or a nested run. It preserves the board at the intro boundary.

An ordered cascade carries the server's gravity, three board snapshots, exact removal positions, activated multipliers, chain multiplier, special multiplier and the list of paid clusters. Each cluster includes its symbol, winning cells and its settled contribution. The contributions reconcile with the change in cumulative `winAfter`. Removal-only cells can receive explosion effects while the hit display reflects the winning clusters. A Chaos Event can additionally supply `transformPositions` and `gravity` at feature start. The Scatter award follows the final base board, followed by its exact Free Spins rounds and counters.

`final` carries the authoritative settled payout and final board. The encoder and decoder verify that all cumulative transitions reconcile with `payoutMultiplier`, which the Stake Book expresses in integer hundredths of a bet. The package writer checks the Stake 0.10× increment and exact agreement between each Book entry and its lookup-table row.

## Approved payout settlement

The exporter applies the 10,000× cap to the cumulative raw Math payout, then rounds to the nearest 0.10× of the base bet. Exact halfway values round up. A raw payout of 1.286× or 1.250× settles at 1.30×, and 0.04× settles at 0.00×. The Book stores those settled values as `130`, `130` and `0` respectively.

Each cluster's settled contribution is the difference between consecutive settled cumulative values. This carries fractional payouts forward across clusters and cascades and reconciles every displayed win with the final payout. A recorded cluster may contribute 0.00× at its point in the sequence. The frontend presents the values supplied by the Book.

## Export and checks

`npm --prefix frontend run smoke:books` builds the Math engine and verifies the approved settlement rule and roundtrip from Math through the encoder and production parser using deterministic test seeds.

`npm --prefix frontend run build:books` builds the offline export CLI in `frontend/dist-books-export/`. The CLI accepts a JSONL list of approved seed weights. Each line contains an increasing safe integer `id`, the exact Math `seed` and a base-10 integer `weight` encoded as a string. The exporter applies the built-in settlement rule and validates every generated Book against the production decoder.

`publishing/prepare-seed-weights.mjs` starts with a fixed independent BASE seed pool, then adds the naturally generated upper-tail outcomes recorded in the validation evidence. It replays the recorded seeds and checks their settled payouts before assigning weights. Ordinary paid Books have a uniform relative weight. Books paying at least 5,000× share a separate weight that targets a maximum win at least once per nine million rounds. Losing weights bring the published RTP to exactly 96.00%. The audit reports the observed simulation frequency and the resulting weighted table probability separately.

```bash
npm --prefix frontend run build:books
node publishing/prepare-seed-weights.mjs \
  --validation publishing/validation/base-v0.3.2-cap-evidence.json \
  --seed-prefix chaos-reels-release-base-v1 \
  --spins 1000000 \
  --output seed-weights.jsonl

node frontend/dist-books-export/export-books.mjs \
  --input seed-weights.jsonl \
  --output settled-books.jsonl

.vendor/stake-math-sdk/env/bin/python publishing/stake_package.py \
  settled-books.jsonl stake-upload \
  --max-payout 1000000 --release
```

The target directory contains `index.json`, the Zstandard-compressed Books and the headerless weighted lookup CSV. The writer reports exact integer max-win and total weights alongside weighted RTP. Release validation rejects a maximum-win rate at or below once per ten million rounds. The release owner must verify the produced files with the Stake Math SDK and approved Studio launch configuration before upload.

Set `VITE_CHAOS_REELS_BASE_RTP_PERCENT` to the audited package RTP as a percentage for the paired frontend build. The UI displays it when the RGS jurisdiction permits disclosure.
