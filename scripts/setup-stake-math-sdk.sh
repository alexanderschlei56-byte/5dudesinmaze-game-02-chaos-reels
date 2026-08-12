#!/usr/bin/env bash
set -euo pipefail

SDK_REPOSITORY="${STAKE_MATH_SDK_REPOSITORY:-https://github.com/StakeEngine/math-sdk.git}"
SDK_COMMIT="${STAKE_MATH_SDK_COMMIT:-e2f0db9cf04cb3b0202fa3747ce173a46ac0aa7f}"
SDK_DIR="${STAKE_MATH_SDK_DIR:-.vendor/stake-math-sdk}"
PYTHON_BIN="${PYTHON_BIN:-python3}"

"${PYTHON_BIN}" - <<'PY'
import sys
if sys.version_info < (3, 12):
    raise SystemExit(f"Stake Math SDK requires Python >=3.12; found {sys.version.split()[0]}")
print(f"Python {sys.version.split()[0]} OK")
PY

if ! command -v git >/dev/null 2>&1; then
  echo "git is required" >&2
  exit 1
fi

if ! command -v make >/dev/null 2>&1; then
  echo "make is required for the recommended Stake Math SDK setup" >&2
  exit 1
fi

if [[ ! -d "${SDK_DIR}/.git" ]]; then
  rm -rf "${SDK_DIR}"
  mkdir -p "$(dirname "${SDK_DIR}")"
  git clone --filter=blob:none "${SDK_REPOSITORY}" "${SDK_DIR}"
fi

git -C "${SDK_DIR}" fetch --depth=1 origin "${SDK_COMMIT}"
git -C "${SDK_DIR}" checkout --detach "${SDK_COMMIT}"

(
  cd "${SDK_DIR}"
  make setup
  env/bin/python -m pip show stakeengine >/dev/null
)

cat <<EOF
Stake Engine Math SDK ready.
Directory: ${SDK_DIR}
Pinned commit: ${SDK_COMMIT}
Activate: source ${SDK_DIR}/env/bin/activate
Example: ${SDK_DIR}/env/bin/python ${SDK_DIR}/games/0_0_cluster/run.py

CHAOS REELS production math remains in this repository's TypeScript math/ package.
The SDK checkout is reference/publish tooling and is intentionally not committed.
EOF
