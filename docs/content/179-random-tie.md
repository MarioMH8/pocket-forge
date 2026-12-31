# Random tie-break with the combat RandomPocket

> Epic: #82 — Esqueleto de una batalla Gen 1
> Parent story: #176
> Task: #179 — Resolver empates con el estado aleatorio del combate y conservar el estado avanzado
> Blocked by: #177, #178. Unblocks: #180.

## Scope and privacy

This document is internal to the Duelmon plugin. It records how the Phase 2 turn
resolves an exact priority and Speed tie with the combat `RandomPocket`, advances
the state only for a tie, and keeps the advanced state in the resulting combat.

It does not change the priority comparison, the Speed source, or the readable
history. The history gains the priority and the random tie explanation in #180.

## Decision

`DuelmonTurnOrder.fromDeclarations(combat, declarations)` groups the declarations
by priority and Speed. Each group with more than one declaration is an exact tie:

1. the group is shuffled with `combat.randomPocket.shuffle(group)`;
2. the shuffled order becomes the order of that group;
3. the random state returned by `shuffle` replaces the previous state;
4. every declaration in the group carries `tieBreak: true`.

A group with one declaration keeps the input entry and consumes no randomness.

The shuffle is deterministic for a given `RandomPocket` state, so the same
starting combat and the same declarations always produce the same order. A
different state can produce a different order, which is the intended random
tie.

## Random state

The order exposes the advanced state through `randomPocket`. `DuelmonCombatTurn`
threads it into the combat used for the first action:

```ts
const order = DuelmonTurnOrder.fromDeclarations(combat, declarations);
const current = Combat.fromPrimitives({
  ...combat.toPrimitives(),
  randomPocket: order.randomPocket.toPrimitives(),
});
```

This has three consequences:

- without a tie, the state is identical to the input, so the combat keeps the
  same RNG state;
- with a tie, the state advances before the first action, so the final combat
  carries the advance even if the first action is skipped or completes the
  battle;
- the next turn starts from the advanced state, so replaying a turn sequence
  continues the same random stream.

## Failure

A failed declaration set does not build the order, so it consumes no randomness.
A tie is only shuffled after `DuelmonTurnDeclarations.receive` returned all valid
declarations. The caller keeps the original `Combat` on failure.

## What is not applied

- `speedStage` stat stages;
- paralysis or any other status condition;
- switching priority;
- accuracy, PP, items, or fleeing.

## Tests

The behaviour is covered by:

- [`plugins/duelmon/tests/domain/turn/duelmon-turn-order.test.ts`](../../plugins/duelmon/tests/domain/turn/duelmon-turn-order.test.ts):
  a tie is decided by the random state, both entries are marked as a tie, the
  state advances only for a tie, and the result is reproducible.
- [`plugins/duelmon/tests/domain/turn/duelmon-combat-turn.test.ts`](../../plugins/duelmon/tests/domain/turn/duelmon-combat-turn.test.ts):
  different seeds produce different orders, and the resolved combat keeps the
  advanced state for a tie and the original state without one.
- [`plugins/duelmon/tests/integration/turn-order-product.test.ts`](../../plugins/duelmon/tests/integration/turn-order-product.test.ts):
  the real plugin, bindings, rules, and mechanics resolve a tie from the random
  state.

## Results

Executed on 2026-12-04:

| Command | Result |
| --- | --- |
| `bun test plugins/duelmon --conditions=development` | 409 pass, 0 fail, 1617 expect() calls, 35 files |
| `bun run test` | 656 pass, 0 fail, 3237 expect() calls, 63 files |
| `bun run typecheck` | Pass |
| `bun run lint:ci` | Pass |

## Acceptance criteria

- [x] The tie is resolved with the combat random state.
- [x] The random state advances only when there is a tie.
- [x] Without a tie, the order consumes no random state.
- [x] The resulting combat keeps the advanced random state.
- [x] The same starting point and decisions produce the same order.

## References

- [Epic #82 — Esqueleto de una batalla Gen 1](https://github.com/MarioMH8/pocket-forge/issues/82)
- Parent story #176.
- Task #179 — Resolver empates con el estado aleatorio del combate.
- [Phase 2 turn order](./177-phase-2-order.md).
- [Phase 2 priority order](./178-priority-order.md).
- [Duelmon glossary](../../plugins/duelmon/CONTEXT.md).
