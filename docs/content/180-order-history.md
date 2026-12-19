# Recording priority and the random tie in the history

> Epic: #82 — Esqueleto de una batalla Gen 1
> Parent story: #176
> Task: #180 — Registrar prioridad y empate en el historial
> Blocked by: #178, #179.

## Scope and privacy

This document is internal to the Duelmon plugin. It records how every resolved
action keeps its zero-based turn order, declared Move priority, Speed, and random
tie-break flag, and how the readable history uses them.

It does not change the order computation, the random tie, the priority
comparison, or the report text.

## Action identity

`DuelmonCombatTurnAction` now carries:

```ts
interface DuelmonCombatTurnActionData {
  readonly actorId: string;
  readonly combat: Combat;
  readonly damage?: number;
  readonly effectiveness?: number;
  readonly moveId: string;
  readonly order: number;
  readonly priority: number;
  readonly speed: number;
  readonly targetId: string;
  readonly tieBreak: boolean;
}
```

- `order` is the zero-based position the action had in the resolved turn.
- `priority` is the priority of the declared Move.
- `speed` is the actor Speed read from the state that ordered the turn.
- `tieBreak` is `true` when an exact priority and Speed tie decided the position.

The turn service fills these values from `DuelmonTurnOrder` while it resolves the
actions, so they cannot be inferred differently by the history.

## History primitives

`DuelmonCombatHistoryActionPrimitives` gains `order` and `priority`:

```ts
interface DuelmonCombatHistoryActionPrimitives {
  readonly actorId: string;
  readonly damage?: number;
  readonly effectiveness?: number;
  readonly moveId: string;
  readonly order: number;
  readonly priority: number;
  readonly speed: number;
  readonly targetId: string;
  readonly tieBreak: boolean;
}
```

`DuelmonCombatHistory.recordTurn` copies the values from each resolved action, so
the persisted entry and the turn result agree.

## Readable text

The action line now includes the position, the priority, the Speed relation, and
the random tie:

```text
player-emberling acted first with ember-burst on opponent-aquafin (Priority 0, Speed 70 > 48)
opponent-aquafin acted second with aqua-burst on player-emberling (Priority 0, Speed 48 < 70)
```

A positive priority is rendered with a sign:

```text
player-emberling acted first with quick-jab on opponent-aquafin (Priority +1, Speed 10 < 100)
```

An exact tie states that the random state decided the order:

```text
player-emberling acted first with ember-burst on opponent-aquafin (Priority 0, Speed 70 = 70, random tie-break)
```

`first` and `second` come from the recorded `order`, not from the combatant
position or the event sequence. That keeps the text right when the random state
puts the opponent first.

## Invariants

1. **Same values.** The entry copies `order`, `priority`, `speed`, and `tieBreak`
   from the action the turn resolved.
2. **Real order.** The entry list order is the turn order, which is also the
   `move-used` event order.
3. **No invented values.** Priority comes from the declared Move, Speed from the
   battle state, and the tie flag from the order that decided the position.
4. **Readable.** The line names the priority, the Speed relation, and the random
   tie without exposing formulas.

## Tests

The behaviour is covered by:

- [`plugins/duelmon/tests/domain/history/duelmon-combat-history-entry.test.ts`](../../plugins/duelmon/tests/domain/history/duelmon-combat-history-entry.test.ts):
  priority text, random tie text, order-based first/second, and round-trips.
- [`plugins/duelmon/tests/domain/history/duelmon-combat-history.test.ts`](../../plugins/duelmon/tests/domain/history/duelmon-combat-history.test.ts):
  recorded action primitives and text.
- [`plugins/duelmon/tests/integration/turn-order-product.test.ts`](../../plugins/duelmon/tests/integration/turn-order-product.test.ts):
  the real resolution and its recorded history agree.
- [`plugins/duelmon/tests/integration/turn-history.test.ts`](../../plugins/duelmon/tests/integration/turn-history.test.ts)
  and [`history-reconstruction-product.test.ts`](../../plugins/duelmon/tests/integration/history-reconstruction-product.test.ts):
  the readable history of real battles.

## Results

Executed on 2026-12-04:

| Command | Result |
| --- | --- |
| `bun test plugins/duelmon --conditions=development` | 410 pass, 0 fail, 1617 expect() calls, 35 files |
| `bun run test` | 657 pass, 0 fail, 3237 expect() calls, 63 files |
| `bun run typecheck` | Pass |
| `bun run lint:ci` | Pass |

## Acceptance criteria

- [x] The history shows the priority and Speed of every action.
- [x] The history states when a random tie-break decided the order.
- [x] The recorded order matches the real resolution.
- [x] The text is readable without implementation knowledge.
- [x] There are no duplicated entries or invented data.

## References

- [Epic #82 — Esqueleto de una batalla Gen 1](https://github.com/MarioMH8/pocket-forge/issues/82)
- Parent story #176.
- Task #180 — Registrar prioridad y empate en el historial.
- [Phase 2 turn order](./177-phase-2-order.md).
- [Phase 2 priority order](./178-priority-order.md).
- [Random tie-break](./179-random-tie.md).
- [Duelmon glossary](../../plugins/duelmon/CONTEXT.md).
