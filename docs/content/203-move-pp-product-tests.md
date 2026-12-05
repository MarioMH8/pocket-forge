# Move PP product tests

> Epic: #82 — Esqueleto de una batalla Gen 1
> User story: #191 — Ver y gastar puntos de poder
> Task: #203 — Probar inicialización, consumo, fallo, múltiples movimientos y serialización
> Blocked by: #198, #199, #200, #201, #202

## Scope and privacy

This change adds the product test matrix for the Phase 2 Move PP slice. Every
scenario starts from the real content contract and composes the real
`DuelmonCombatPlugin`, action bindings, rules, and `Gen1UseMoveMechanics`. No
double replaces the plugin, the actions, the mechanics, or the recording.

It does not change production behaviour or implement the zero-use block, which
belongs to story #192.

## Fixture and scenarios

The default start is `emberling` (Speed 70) with `ember-burst` (`25`) and
`tackle` (`35`) against `aquafin` (Speed 48) with `aqua-burst` (`25`) and
`tackle` (`35`). The miss scenario replaces the player loadout with
`ember-spark` (`25`, accuracy 90) and `tackle`, and raises the player Speed to
100 with seed 4.

The suite lives in
[`plugins/duelmon/tests/integration/move-pp-product.test.ts`](../../plugins/duelmon/tests/integration/move-pp-product.test.ts)
and covers:

1. every known Move starts at its catalog maximum;
2. a hit spends one use of the used Move;
3. the other Move and the other combatant keep their uses;
4. a miss still spends one use;
5. both combatants can spend the same Move without sharing its uses;
6. a second turn keeps the uses spent in the first one;
7. the state survives serialization and the history round-trips;
8. the history records `ember-burst has 24/25 uses left.` for each resolved
   action;
9. a Move with zero uses is still declared and resolved in this story.

The scenario builder now rebuilds `movePp` when a test replaces a loadout, so a
missable Move starts with its own catalog record instead of the default one.

## Results

Executed on 2026-12-05:

| Command | Result |
| --- | --- |
| `bun test plugins/duelmon/tests/integration/move-pp-product.test.ts --conditions=development` | 8 pass, 0 fail, 33 expect() calls |
| `bun test plugins/duelmon/tests/domain/turn/duelmon-turn-declarations.test.ts --conditions=development` | 28 pass, 0 fail, 102 expect() calls |
| `bun run test` | 727 pass, 0 fail, 3508 expect() calls, 69 files |
| `bun run typecheck` | Pass |
| `bun run lint:fix` | Pass |

| Acceptance criterion | Test or evidence | Result |
| --- | --- | --- |
| Initialization test | `starts every known Move with its current and maximum uses` | pass |
| Consumption on a hit | `spends one use on a hit without touching another Move or combatant` | pass |
| Consumption on a miss | `spends one use when the Move misses` | pass |
| Per Move and per combatant | `spends one use on a hit without touching another Move or combatant`; `keeps the uses of each combatant when both use the same Move` | pass |
| Serialization | `keeps the spent uses in the state and across serialization` | pass |
| No PP restoration | `does not restore spent uses on the next turn` | pass |
| Results documented | This record | pass |

## Acceptance criteria

- [x] Initialization test.
- [x] Consumption-on-hit test.
- [x] Consumption-on-miss test.
- [x] Per-Move and per-combatant test.
- [x] Serialization test.
- [x] Results documented.

## References

- Epic #82 — Esqueleto de una batalla Gen 1
- User story #191 — Ver y gastar puntos de poder
- Task #203 — Probar inicialización, consumo, fallo, múltiples movimientos y serialización
- [Move PP state](./198-move-pp-state.md)
- [Move PP initialization](./199-move-pp-start.md)
- [Move PP display](./200-move-pp-display.md)
- [Move PP consumption](./201-move-pp-consumption.md)
- [Move PP history](./202-move-pp-history.md)
- [Duelmon glossary](../../plugins/duelmon/CONTEXT.md)
