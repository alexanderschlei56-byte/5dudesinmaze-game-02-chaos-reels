# Stake Event Contract v1 — Multiplier Extension

This is an additive, backward-compatible extension of `docs/stake-event-contract-v1.md`.

A `cascade` event may include:

```ts
multipliers?: Array<{
  position: Position;
  value: 2 | 3 | 5 | 10 | 25;
}>
```

Rules:

- `position` must point to a `multiplier` symbol in `boardBefore`.
- The activation position must be part of `removedCells` for that cascade.
- `value` is outcome-authoritative and must be one of `2×`, `3×`, `5×`, `10×`, or `25×`.
- Multiple activations may be supplied in deterministic event order.
- The frontend may display individual values and their combined product, but it never calculates or changes the authoritative payout.
- The frontend must never draw a multiplier value locally or use RNG as a fallback.
- Replay/resume preserves the exact activation positions and values from the validated event stream.

Because `multipliers` is optional, existing contract-v1 event streams remain valid. Any incompatible future schema change requires a new contract version.
