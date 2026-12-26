# Phase 2 turn order product tests

> Epic: #82 — Esqueleto de una batalla Gen 1
> Parent story: #176
> Task: #181 — Probar prioridad, velocidad, empate aleatorio y repetibilidad
> Blocked by: #177, #178, #179, #180.

## Scope and privacy

This document records the product test matrix for the Phase 2 turn order and its
results. The tests start from the real content contract and compose the real
Duelmon plugin, action bindings, composition and knockout rules, and Gen 1
mechanics.

The only double is `RecordingResolver`, which delegates to the real plugin and
keeps the combat it receives. It exists to inspect the random state after the
order and before the first action draws.

## Scenarios

The product suite lives in
[`plugins/duelmon/tests/integration/phase-2-order-product.test.ts`](../../plugins/duelmon/tests/integration/phase-2-order-product.test.ts).

| Scenario | What it proves |
| --- | --- |
| Priority | A priority `+1` Move from a Speed 10 combatant acts before a priority `0` Move from a Speed 100 combatant. |
| Speed | With equal priority, the Speed 100 combatant acts before the Speed 70 one. |
| Random tie | With equal priority and Speed, seed 42 resolves player first and seed 99 resolves opponent first. |
| Repetition | The same starting combat and declarations produce the same actions, events, and final combat without mutating the input. |
| Random state | The first action receives the unchanged state without a tie and an advanced state with a tie; the final combat keeps the advance. |
| History | The recorded actions keep `order`, `priority`, `speed`, and `tieBreak`, and the text states priority, Speed, and the random tie. |
| Default priority | `ember-burst` and `aqua-burst` resolve with priority `0`. |
| No Phase 3 | `speedStage` and `paralysis` do not change the order or the Speed values. |

## Coverage map

| Acceptance criterion | Test |
| --- | --- |
| Priority `+1` acts before `0` even when slower | `acts with a priority +1 Move before a priority 0 Move even when slower` |
| Equal priority: faster acts first | `acts with the faster creature first when the priorities match` |
| Equal priority and Speed: the random state decides | `decides an exact priority and Speed tie with the combat random state` |
| Same start and decisions produce the same order | `is reproducible from the same starting point and declarations` |
| Random state advances only on a tie and is kept | `advances the random state only for a tie and keeps it in the resolved combat` |
| History shows priority, Speed, and the tie | `records priority, Speed, and the random tie in the history` |
| Default priority is `0` | `treats a Move without a positive or negative priority declaration as priority 0` |
| No Phase 3 stages or paralysis | `does not apply speed stages or paralysis to the order` |

## Results

Executed on 2026-12-04:

| Command | Result |
| --- | --- |
| `bun test plugins/duelmon/tests/integration/phase-2-order-product.test.ts --conditions=development` | 8 pass, 0 fail, 30 expect() calls |
| `bun test plugins/duelmon --conditions=development` | 418 pass, 0 fail, 1647 expect() calls, 36 files |
| `bun run test` | 665 pass, 0 fail, 3267 expect() calls, 64 files |
| `bun run typecheck` | Pass |
| `bun run lint:ci` | Pass |

## Acceptance criteria

- [x] Priority test: `+1` acts before `0` even when slower.
- [x] Speed test: with equal priority, the faster creature acts first.
- [x] Tie test: with equal priority and Speed, the random state decides.
- [x] Repetition test: the same start and decisions produce the same order.
- [x] Random state test: advances only with a tie and is kept.
- [x] History test: shows priority, Speed, and the tie.
- [x] Results documented.

## References

- [Epic #82 — Esqueleto de una batalla Gen 1](https://github.com/MarioMH8/pocket-forge/issues/82)
- Parent story #176.
- Task #181 — Probar prioridad, velocidad, empate aleatorio y repetibilidad.
- [Phase 2 turn order](./177-phase-2-order.md).
- [Phase 2 priority order](./178-priority-order.md).
- [Random tie-break](./179-random-tie.md).
- [Order history](./180-order-history.md).
- [Duelmon glossary](../../plugins/duelmon/CONTEXT.md).
