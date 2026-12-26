# Recording damage and effectiveness in the history

> Epic: #82 — Esqueleto de una batalla Gen 1
> Parent story: #146 — Leer un registro básico del combate
> Task: #148 — Registrar daño y eficacia en cada acción
> Blocked by: #147. Unblocks: #149.

## Scope and privacy

This document is internal to the Duelmon plugin. It records how every resolved
action keeps the damage and type effectiveness of its real resolution and how
the readable action text explains them.

It does not change the combat rules, the snapshot, the turn-order contract, or
the faint and result entries. It adds no UI, persistence, or later-phase state.

## Source of truth

`DuelmonCombatTurn.resolve` already receives the transition of every action it
runs. The transition carries the `move-used` event emitted by the real resolution,
including its `damage` and `effectiveness` payload. The turn reads those values
from the event before merging it into the turn resolution:

```ts
const moveUsed = DuelmonCombatTurn.moveUsed(resolved.events);

DuelmonCombatTurnAction.create(
  declaration.actor.id,
  declaration.moveId,
  declaration.target.id,
  resolved.combat,
  orderedDeclaration.speed,
  orderedDeclaration.tieBreak,
  moveUsed?.payload.damage,
  moveUsed?.payload.effectiveness
);
```

The event is narrowed with a `MoveUsedEvent` type predicate, so no cast is
needed. The action never derives damage or effectiveness from the combat
snapshots, the catalog, or a sibling calculation. A `move-missed` action has no
`move-used` event, so both fields stay absent instead of inventing a value.

## Action fields

```ts
interface DuelmonCombatTurnAction {
  readonly actorId: string;
  readonly combat: Combat;
  readonly damage: number | undefined;
  readonly effectiveness: number | undefined;
  readonly moveId: string;
  readonly speed: number;
  readonly targetId: string;
  readonly tieBreak: boolean;
}
```

`damage` and `effectiveness` are optional trailing parameters of
`DuelmonCombatTurnAction.create`, so the existing six-argument calls keep
compiling. `DuelmonCombatHistory.recordTurn` copies both values into the action
primitives only when present:

```ts
const actionPrimitives: DuelmonCombatHistoryActionPrimitives = {
  actorId: action.actorId,
  ...(action.damage !== undefined && { damage: action.damage }),
  ...(action.effectiveness !== undefined && { effectiveness: action.effectiveness }),
  moveId: action.moveId,
  speed: action.speed,
  targetId: action.targetId,
  tieBreak: action.tieBreak,
};
```

The history entry format keeps its existing invariant: damage and effectiveness
travel together, and a miss leaves both absent. Recording never duplicates an
action or adds a value that the resolution did not produce. The same real damage
now drives the faint entry that
[task #149](./149-history-faint-result.md) records immediately after an action
that leaves its target at zero hit points or below.

## Readable text

The action text keeps its existing order line exactly as it was. When the action
dealt damage, one outcome line follows it and precedes the blank line and the
`DuelmonCombatReport`:

| Effectiveness | Outcome line |
| --- | --- |
| `0` | `It had no effect.` |
| `> 1` | `It dealt <damage> damage. It was super effective.` |
| `> 0` and `< 1` | `It dealt <damage> damage. It was not very effective.` |
| `1` | `It dealt <damage> damage.` |

The text uses the recorded damage number only. It names no formula, stat,
multiplier, or later-phase state.

```text
player-emberling acted first with ember-burst on opponent-aquafin (Speed 70 > 48)
It dealt 15 damage. It was not very effective.

Combat "combat-1"
...
```

```text
opponent-aquafin acted second with aqua-burst on player-emberling (Speed 48 < 70)
It dealt 42 damage. It was super effective.

Combat "combat-1"
...
```

```text
player-emberling acted first with ember-burst on opponent-aquafin (Speed 70 > 48)
It had no effect.

Combat "combat-1"
...
```

When the action missed, the text keeps only the order line and the report:

```text
player-emberling acted first with ember-burst on opponent-aquafin (Speed 70 > 48)

Combat "combat-1"
...
```

## Tests

The behaviour is covered by:

- [`plugins/duelmon/tests/domain/turn/duelmon-combat-turn.test.ts`](../../plugins/duelmon/tests/domain/turn/duelmon-combat-turn.test.ts)
  for reading the values from the real `move-used` event rather than a sibling
  damage value, and for leaving both fields absent after a miss.
- [`plugins/duelmon/tests/domain/history/duelmon-combat-history-entry.test.ts`](../../plugins/duelmon/tests/domain/history/duelmon-combat-history-entry.test.ts)
  for neutral, super effective, not very effective, immune, and missing-damage
  readable text.
- [`plugins/duelmon/tests/integration/turn-history.test.ts`](../../plugins/duelmon/tests/integration/turn-history.test.ts)
  for recording the real resolution values and their readable text after a turn
  through the real plugin and `Gen1UseMoveMechanics`.
- [`plugins/duelmon/tests/integration/turn-order-product.test.ts`](../../plugins/duelmon/tests/integration/turn-order-product.test.ts)
  for the extended action identity in the product scenarios.

| Acceptance criterion | Test | Result |
| --- | --- | --- |
| Every action records the damage dealt | `exposes the damage and effectiveness of the resolved move-used event`; `records the damage and effectiveness of the real resolution in the action entries` | Pass |
| Every action records the Move effectiveness | `exposes the damage and effectiveness of the resolved move-used event`; `records the damage and effectiveness of the real resolution in the action entries` | Pass |
| The values match the real resolution | `exposes the damage and effectiveness of the resolved move-used event`; `leaves damage and effectiveness absent for a missed action` | Pass |
| The text explains damage and effectiveness readably | `explains neutral damage in the action text`; `explains super effective damage in the action text`; `explains not very effective damage in the action text`; `explains an immune action as having no effect`; `adds no outcome line when the action has no damage` | Pass |
| There are no duplicated entries or invented values | `records the damage and effectiveness of the real resolution in the action entries`; `does not duplicate an action` | Pass |

## Results

Executed on 2026-12-03:

| Command | Result |
| --- | --- |
| `bun test plugins/duelmon --conditions=development` | 375 pass, 0 fail, 1421 expect() calls, 34 files |
| `bun run test` | 622 pass, 0 fail, 3041 expect() calls, 62 files |
| `bun run typecheck` | Pass |
| `bun run lint:fix` | Pass |

## Acceptance criteria

- [x] Cada acción registra el daño causado.
- [x] Cada acción registra la eficacia del movimiento.
- [x] Los valores coinciden con el resultado real de la resolución.
- [x] El texto de la entrada explica el daño y la eficacia de forma legible.
- [x] No hay entradas duplicadas ni valores inventados.

## References

- [Epic #82 — Esqueleto de una batalla Gen 1](https://github.com/MarioMH8/pocket-forge/issues/82)
- Parent story #146 — Leer un registro básico del combate.
- Task #147 — Definir el formato de entrada del historial básico y su extensión para daño y eficacia.
- [Basic combat history entry format](./147-history-entry-format.md).
- [Recording the turn order in the history](./127-order-history.md).
- [Duelmon glossary](../../plugins/duelmon/CONTEXT.md).
