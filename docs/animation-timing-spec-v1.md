# CHAOS REELS — Animation Timing Specification v1

The frontend visualizes an already-resolved deterministic outcome. Animation never chooses symbols, wins, cascades, multipliers, feature outcomes, or refill symbols.

State flow: `IDLE → DROP → MATCH → EXPLODE → CLEAR → GRAVITY → REFILL → CHAIN → COMPLETE`.

Timing targets: initial drop 320 ms, match glow 160 ms, explosion 220 ms, clear 0 ms, gravity 240 ms, refill 260 ms, chain update 120 ms, between cascades 90 ms.

Gravity follows the outcome direction. Refill symbols come only from `boardAfterRefill`. Replays with identical outcome data reproduce the same visual sequence.