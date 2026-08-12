# CHAOS REELS — Stake Engine Math SDK Reference Setup

## Decision

CHAOS REELS keeps its production math in the repository's TypeScript `math/` package. That engine has already passed the large-sample development validation gates.

The official Stake Engine Math SDK is maintained here as **reference and publication tooling**, not as a replacement math implementation.

Stake Engine currently permits compatible custom math solutions, but publication still requires Stake-compatible static outcome files.

## Pinned official SDK revision

For reproducible development setup, this repository currently pins:

```text
e2f0db9cf04cb3b0202fa3747ce173a46ac0aa7f
```

The setup script still allows an explicit override through `STAKE_MATH_SDK_COMMIT` when we intentionally validate a newer official revision.

## Requirements

Required for the reference SDK setup:

- Git
- Make
- Python 3.12 or newer
- pip / venv support

Rust/Cargo is required only when using the SDK optimization algorithm. The reference smoke test deliberately disables optimization so a normal SDK/setup verification does not require Rust.

## Setup

From the CHAOS REELS repository root:

```bash
bash scripts/setup-stake-math-sdk.sh
```

Default checkout directory:

```text
.vendor/stake-math-sdk
```

The script:

1. verifies Python >=3.12;
2. clones the official Math SDK if needed;
3. checks out the pinned revision;
4. runs the SDK's recommended `make setup`;
5. verifies the editable `stakeengine` Python package installation.

The checkout is local tooling and must not be committed into the game repository.

## Optional paths / overrides

```bash
STAKE_MATH_SDK_DIR=/tmp/stake-math-sdk \
STAKE_MATH_SDK_COMMIT=<verified-sha> \
bash scripts/setup-stake-math-sdk.sh
```

A repository override is also available through `STAKE_MATH_SDK_REPOSITORY` for troubleshooting redirects or approved mirrors. Production development should stay on the official upstream source.

## Example-game smoke

CI runs the SDK's `0_0_cluster` example on a reduced deterministic development workload. The CI patch changes only execution scale/settings in the temporary SDK checkout:

- one simulation thread;
- a very small simulation count per mode;
- optimizer disabled;
- analytics disabled;
- output generation retained.

This validates installation and actual game execution without spending production-scale compute on an upstream sample.

The smoke then verifies that the SDK produced its normal library output categories, including compressed books, lookup tables and configuration files.

## CHAOS REELS local math

CHAOS REELS itself remains:

```bash
cd math
npm install
npm run build
```

Simulation runner examples remain under `simulations/`.

The Stake SDK sample output is not used to tune or alter CHAOS REELS RTP. Any later change to CHAOS REELS math parameters must go through the project's large-sample verification rules.

## Publication boundary

Before Stake publication, our own deterministic CHAOS REELS outcomes must be exported into the Stake-required static math format. At minimum, the publishing package requires an index file, lookup-table CSV and compressed JSON-lines event books for each mode.

That final game-specific publish-package validation belongs to the publishing/release milestone; the SDK reference setup established here gives us a reproducible upstream format/tooling baseline.
