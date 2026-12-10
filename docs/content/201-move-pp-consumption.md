# Move PP consumption

> Epic: #82 — Esqueleto de una batalla Gen 1
> User story: #191 — Ver y gastar puntos de poder
> Task: #201 — Consumir un punto al resolver una acción, incluido el fallo
> Blocked by: #199

## Scope and privacy

This change spends one `movePp` use when the `useMove` action resolves. It covers
a hit, a miss, and an immune hit, keeps the spend per combatant and per Move, and
never produces a negative count.

It does not block a Move with zero uses (#192), render the remaining uses
(#200), add a dedicated history line (#202), restore PP, add items, berries, or
resource Moves.

## Decisions

- **The spend happens at resolution, not at declaration.** Every successful
  action transition writes the new PP. A validation failure or a resolution error
  returns before the write, so an unresolved action spends nothing.
- **A miss and an immune hit spend one use.** Both are resolved uses of the Move.
  The immunity branch returns before accuracy and damage, so it applies the spend
  explicitly.
- **Current uses clamp at zero.** This story does not block a Move without uses,
  so using one at zero leaves it at zero instead of producing a negative value.
- **The transform is pure and scoped.** `DuelmonCombatAttributes.consumeMovePp`
  returns a new primitives snapshot, touches only the acting combatant and the
  used Move, and leaves the input untouched. The live-state transform lives in
  the support layer, not in the Move PP value view.
- **A missing record is a no-op.** Synthetic combats outside the start contract
  may not model PP; the action still resolves. Started combats always have one
  record per known Move (#199).

## Fixture and scenarios

The default combat start gives `emberling` `ember-burst` (`25`) and `tackle`
(`35`), and `aquafin` `aqua-burst` (`25`) and `tackle` (`35`). The action tests
use the real plugin, bindings, and `Gen1UseMoveMechanics`.

The tests cover:

1. a hit spends one use of the used Move;
2. a miss spends one use;
3. an immune hit spends one use;
4. using one Move does not spend another Move or another combatant;
5. a zero count stays at zero and the action still resolves;
6. a rejected action leaves the combat unchanged;
7. the state transform is pure and tolerates a missing record;
8. the input snapshot is never mutated.

## Results

Executed on 2026-12-05:

| Command | Result |
| --- | --- |
| `bun test plugins/duelmon/tests/domain/combat/duelmon-move-pp.test.ts plugins/duelmon/tests/domain/action/use-move/use-move.action.test.ts --conditions=development` | 34 pass, 0 fail, 109 expect() calls |
| `bun run test` | 716 pass, 0 fail, 3468 expect() calls, 68 files |
| `bun run typecheck` | Pass |
| `bun run lint:fix` | Pass |

| Acceptance criterion | Test or evidence | Result |
| --- | --- | --- |
| Using a Move reduces its current uses by one | `deals damage, emits an event, and advances the RandomPocket` now asserts `24` | pass |
| A miss also spends one use | `emits a miss event and leaves HP unchanged when accuracy fails` asserts `4` | pass |
| An unresolved action spends nothing | The rejected Status move test keeps the combat unchanged; all failures return before the write | pass |
| The spend is per combatant and per Move | `does not spend another Move or another combatant` | pass |
| The resulting state keeps the current uses | The successor combat carries the spent record; a zero count stays at zero | pass |

## Acceptance criteria

- [x] Using a Move reduces its current uses by one.
- [x] A miss also spends one use.
- [x] An unresolved action spends nothing.
- [x] The spend is per combatant and per Move.
- [x] The resulting state keeps the current uses.

## References

- Epic #82 — Esqueleto de una batalla Gen 1
- User story #191 — Ver y gastar puntos de poder
- Task #201 — Consumir un punto al resolver una acción, incluido el fallo
- [Move PP initialization](./199-move-pp-start.md)
- [Move PP display](./200-move-pp-display.md)
- [Duelmon glossary](../../plugins/duelmon/CONTEXT.md)
