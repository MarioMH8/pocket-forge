# Move PP display

> Epic: #82 — Esqueleto de una batalla Gen 1
> User story: #191 — Ver y gastar puntos de poder
> Task: #200 — Mostrar los puntos actuales y máximos en la vista y el reporte
> Blocked by: #198, #199

## Scope and privacy

This change exposes the `movePp` state through the Duelmon combatant view and
renders the current and maximum PP of every Move in the Duelmon combat report.
The start entry of the history uses the same report, so the initial state also
shows the remaining uses.

It does not consume PP (#201), add a dedicated history line (#202), block Moves
without uses (#192), or build a visual interface. It also does not restore PP,
add items, berries, or resource Moves.

## Decisions

- **The combatant view parses the records once.** `DuelmonCombatant.movePp()`
  reads the `movePp` attribute through `DuelmonMovePp.fromValues` and caches the
  value. The view never keeps a manual copy of the combat state.
- **The report renders what the state holds.** Each Move line gains
  `, PP <current>/<max>` from the same combatant the rest of the line reads. A
  combat without the attribute keeps the previous line, so the report stays
  usable for synthetic states.
- **The typed attribute projection stays numeric.** `movePp` is a collection of
  records, so it is exposed as a semantic accessor next to `moves()` and
  `species()`, not as another scalar battle stat. The integration test asserts
  one record per known Move instead of a vacuous key membership.
- **The text is player-readable.** `PP 25/25` is written as remaining uses and
  maximum uses, without internal formulas or state names.

## Fixture and scenarios

The fixture is the default start: `emberling` with `ember-burst` (`25/25`) and
`tackle` (`35/35`), and `aquafin` with `aqua-burst` (`25/25`) and `tackle`
(`35/35`).

The tests cover:

1. the combatant view exposes one record per known Move;
2. the report renders every Move with its current and maximum PP;
3. the report still reads the started combat and stays deterministic;
4. the report no longer excludes PP, while it still excludes later-phase stats;
5. history entry and reconstruction expectations match the new report lines;
6. the integration start test renders the PP values.

## Results

Executed on 2026-12-05:

| Command | Result |
| --- | --- |
| `bun test plugins/duelmon/tests/domain/report plugins/duelmon/tests/domain/combat plugins/duelmon/tests/domain/history plugins/duelmon/tests/integration/combat-start.test.ts --conditions=development` | 115 pass, 0 fail, 385 expect() calls |
| `bun run test` | 708 pass, 0 fail, 3449 expect() calls, 68 files |
| `bun run typecheck` | Pass |
| `bun run lint:fix` | Pass |

| Acceptance criterion | Test or evidence | Result |
| --- | --- | --- |
| The view or report shows current and maximum PP | `renders the initial HP, active combatant, types, moves, and PP` | pass |
| The information matches the state | The report reads `combatant.movePp()` from the same snapshot | pass |
| The texts are understandable | `PP 25/25` next to each Move | pass |
| No data outside the phase is shown | The report still excludes accuracy, priority, status, stats, and level | pass |
| The view or report keeps no manual copy | The report reads the combat views on every render | pass |

## Acceptance criteria

- [x] The view or report shows current and maximum PP.
- [x] The information matches the state.
- [x] The texts are understandable.
- [x] No data outside the phase is shown.
- [x] The view or report keeps no manual copy.

## References

- Epic #82 — Esqueleto de una batalla Gen 1
- User story #191 — Ver y gastar puntos de poder
- Task #200 — Mostrar los puntos actuales y máximos en la vista y el reporte
- [Move PP state](./198-move-pp-state.md)
- [Move PP initialization](./199-move-pp-start.md)
- [Duelmon glossary](../../plugins/duelmon/CONTEXT.md)
