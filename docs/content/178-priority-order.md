# Phase 2 priority order

> Epic: #82 — Esqueleto de una batalla Gen 1
> Parent story: #176
> Task: #178 — Leer la prioridad del movimiento declarado y ordenar por prioridad antes que por velocidad
> Blocked by: #177. Unblocks: #179.

## Scope and privacy

This document is internal to the Duelmon plugin. It records how the Phase 2 turn
order reads the priority of the declared Move, orders by priority before Speed,
and adds a positive-priority Move to the supported test content.

It does not implement the random tie-break yet. Equal priority and Speed still
fall back to the combatant position inherited from Phase 1 until #179 replaces
that fallback. It does not apply stat stages or paralysis. This is a
per-increment record: the final Phase 2 rule is the one documented in
[Phase 2 turn order](./177-phase-2-order.md), and #179 delivers the replacement
of the fallback.

## Contract

`DuelmonSpeedOrder` is replaced by `DuelmonTurnOrder`. The old value object was
built from a Combat alone and could only compare Speed, so it could not read a
Move priority. The new value object is built from the combat that starts the
turn and the validated declarations:

```ts
const order = DuelmonTurnOrder.fromDeclarations(combat, declarations);
const ordered = order.ordered();
```

Each ordered entry carries:

```ts
interface DuelmonOrderedDeclaration {
  readonly declaration: DuelmonTurnDeclaration;
  readonly priority: number;
  readonly speed: number;
  readonly tieBreak: boolean;
}
```

- `priority` is `declaration.move.priority`; the turn never receives a loose
  priority number.
- `speed` is read from the combatant battle state through
  `DuelmonCombatant.speed`.
- `tieBreak` is `true` when another declaration shares the same priority and
  Speed.

## Order

The order is total and independent of the declaration array order:

1. higher Move priority first;
2. equal priority compares battle Speed, higher first;
3. equal priority and Speed keep the combatant position as a temporary fallback
   until #179.

The priority is compared before Speed, so a priority `+1` Move from a slower
combatant still goes before a priority `0` Move from a faster combatant. With
equal priority, the faster combatant goes first.

## Default priority

Every catalog Move carries a `priority` attribute. A Move that does not declare a
positive or negative value maps to `0`, so the default comparison is the same
as the Phase 1 Speed comparison when the declared Moves are not priority Moves.

## Supported content

`Phase2MoveConstraints.SUPPORTED_MOVE_IDS` now includes `quick-jab`, a damaging,
full-accuracy, single-opponent Move with priority `+1` and no status, stat-stage,
or secondary effect. The policy no longer rejects a Move because its priority is
non-zero; it still rejects Status Moves, stat-stage changes, status effects,
drain/recoil, multi-hit Moves, high critical-hit ratios, and unsupported flags.

The content fixture also lists `quick-jab` and checks that the set contains at
least one positive-priority Move.

## Turn integration

`DuelmonCombatTurn.resolve` builds `DuelmonTurnOrder` once from the starting
combat and the validated declarations, then resolves the ordered entries. The
turn still stops at the action that completes the combat and still skips an
actor that is no longer standing.

The order also exposes `randomPocket`. For now it returns the unchanged combat
state; #179 advances it only when priority and Speed tie.

## What is not applied

- `speedStage` stat stages;
- paralysis or any other status condition;
- switching priority;
- a random tie-break (delivered by #179);
- accuracy, PP, items, or fleeing.

## Tests

The behaviour is covered by:

- [`plugins/duelmon/tests/domain/turn/duelmon-turn-order.test.ts`](../../plugins/duelmon/tests/domain/turn/duelmon-turn-order.test.ts):
  priority source, priority before Speed, equal-priority Speed, default priority,
  ignored speed stages and paralysis, and reproducible output.
- [`plugins/duelmon/tests/domain/turn/duelmon-combat-turn.test.ts`](../../plugins/duelmon/tests/domain/turn/duelmon-combat-turn.test.ts):
  the turn service resolves a slower priority `+1` Move first.
- [`plugins/duelmon/tests/domain/start/phase-2-move.constraints.test.ts`](../../plugins/duelmon/tests/domain/start/phase-2-move.constraints.test.ts)
  and [`duelmon-combat-start.content.test.ts`](../../plugins/duelmon/tests/domain/start/duelmon-combat-start.content.test.ts):
  `quick-jab` is supported and the content set includes a positive priority.

## Results

Executed on 2026-12-04:

| Command | Result |
| --- | --- |
| `bun test plugins/duelmon --conditions=development` | 405 pass, 0 fail, 1607 expect() calls, 35 files |
| `bun run test` | 652 pass, 0 fail, 3227 expect() calls, 63 files |
| `bun run typecheck` | Pass |
| `bun run lint:ci` | Pass |

## Acceptance criteria

- [x] Priority is read from the declared Move, not from a loose value.
- [x] The supported content includes at least one positive-priority Move that is
  otherwise Phase 1 compatible.
- [x] A priority `+1` Move acts before a priority `0` Move even when slower.
- [x] With equal priority, the faster creature acts first.
- [x] The default priority is `0`.
- [x] Stat stages and paralysis are not applied.

## References

- [Epic #82 — Esqueleto de una batalla Gen 1](https://github.com/MarioMH8/pocket-forge/issues/82)
- Parent story #176.
- Task #178 — Leer la prioridad del movimiento declarado.
- [Phase 2 turn order](./177-phase-2-order.md).
- [Phase 1 speed order](./123-speed-order.md).
- [Duelmon glossary](../../plugins/duelmon/CONTEXT.md).
