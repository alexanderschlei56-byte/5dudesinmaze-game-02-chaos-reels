# CHAOS REELS ordered Stake Books

Book v2 retains the v1 RGS envelope. `spin_start.contractVersion` is `"2"` and later events appear in Math execution order. Historical v1 Books still use the v1 replay path.

Base play, Free Spins, CHAOS RUN and each CHAOS CORE rebuild use their recorded initial and final boards. These snapshots are required even for sequences with zero cascades. Each `feature_start` and `feature_end` pair brackets one sequence. Repeated Chaos Events use unique phase IDs and carry their canonical `eventId`. A `chaos_core` intro with `introOnly: true` brackets a cue before nested events or a nested run. It preserves the board at the intro boundary.

An ordered cascade carries the server's gravity, three board snapshots, exact removal positions, activated multipliers, chain multiplier, special multiplier and the list of paid clusters. Each cluster includes its symbol, winning cells and its settled contribution. The contributions reconcile with the change in cumulative `winAfter`. Removal-only cells can receive explosion effects while the hit display reflects the winning clusters. A Chaos Event can additionally supply `transformPositions` and `gravity` at feature start. The Scatter award follows the final base board, followed by its exact Free Spins rounds and counters.

`final` carries the authoritative settled payout and final board. The encoder and decoder verify that all cumulative transitions reconcile with `payoutMultiplier`, which the Stake Book expresses in integer hundredths of a bet. The package writer checks the Stake 0.10× increment and exact agreement between each Book entry and its lookup-table row.

## Export and checks

`npm --prefix frontend run smoke:books` builds the Math engine and validates the roundtrip from Math through encoder and production parser using deterministic test seeds and a test-only settlement function.

`npm --prefix frontend run build:books` builds the offline export CLI in `frontend/dist-books-export/`. The CLI accepts a JSONL list of approved seed weights. Each line contains an increasing safe integer `id`, the exact Math `seed` and a base-10 integer `weight` encoded as a string. The settlement module must export a function that takes cumulative raw Math bet multiples and returns integer Stake units. The export validates every generated Book against the production decoder.

```bash
node frontend/dist-books-export/export-books.mjs \
  --input seed-weights.jsonl \
  --settlement approved-settlement.mjs \
  --output settled-books.jsonl

.vendor/stake-math-sdk/env/bin/python publishing/stake_package.py \
  settled-books.jsonl stake-upload \
  --max-payout 1000000
```

The target directory contains `index.json`, the Zstandard-compressed Books and the headerless weighted lookup CSV. The writer reports weighted RTP in decimal form. The release owner must verify the produced files with the Stake Math SDK and approved Studio launch configuration before upload.
