# Exclude Moves without uses

> Epic: #82 — Esqueleto de una batalla Gen 1
> User story: #192 — Bloquear movimientos sin usos
> Task: #205 — Excluir los movimientos sin puntos de la lista y la selección
> Blocked by: #204

## Scope and privacy

This change exposes the Move Availability rule through the Duelmon Combatant
View: `availableMoves()` lists the loadout Moves with uses left in loadout
order, and `isMoveAvailable()` answers for one Move. The full `moves()` list
keeps every known Move, so a caller can render an unavailable Move instead of
losing it.

It does not reject a declaration (#206) or add the player-readable marker to the
report (#207); both read the same rule. It does not restore PP, add items,
berries, or a resource Move, and it never picks a default Move.

## Decisions

- **The view owns the list.** The available list is derived from `moves()` and
  the combatant's own `movePp`, so the UI reads the same combat state that
  resolution uses and cannot drift from a second copy.
- **The full list is not filtered.** `moves()` keeps every known Move and
  `isMoveAvailable()` reports the unavailable ones. A view that dropped the
  entry could not explain why the Move is not selectable.
- **The rule is shared.** Both accessors call `DuelmonMoveAvailability`, the same
  predicate the turn declaration uses in #206, so the selectable list and the
  rejected declaration always agree.
- **No default and no fallback.** When every Move is spent the available list is
  empty; the view does not select the first Move or invent a resource Move.
- **A snapshot without Move PP keeps every Move available.** Synthetic combats
  that predate Move PP stay usable, matching the availability and consumption
  rules.

## Fixture and scenarios

The fixture is the default start: `ember-burst` (`25/25`) and `tackle`
(`35/35`) for `player-emberling`. The zero-use scenarios replace the `current`
value of one or both records. The tests cover:

1. both Moves are available at full PP;
2. a Move at zero is excluded from the available list;
3. the other Move stays available at zero uses of the first;
4. the unavailable Move remains in `moves()`;
5. an empty available list when every Move reaches zero, with no default;
6. every Move stays available when the snapshot does not track Move PP.

## Results

Executed on 2026-12-06:

| Command | Result |
| --- | --- |
| `bun test plugins/duelmon/tests/domain/combat/duelmon-combatant.test.ts --conditions=development` | 11 pass, 0 fail, 26 expect() calls |
| `bun run test` | 742 pass, 0 fail, 3532 expect() calls, 70 files |
| `bun run typecheck` | Pass |
| `bun run lint:fix` | Pass |

| Acceptance criterion | Test or evidence | Result |
| --- | --- | --- |
| A Move with zero uses cannot be selected | `excludes a Move with no uses left from the available Moves`; `isMoveAvailable` returns `false` | pass |
| The list shows that it is not available | `moves()` keeps it and `isMoveAvailable()` reports it; the readable marker ships in #207 | pass |
| The other Moves with uses stay available | `excludes a Move with no uses left from the available Moves` keeps `tackle` | pass |
| No other Move is chosen by default | `has no default Move when every known Move is unavailable` returns an empty list | pass |
| The view or the record shows the reason | The rule exposes the reason; the report line ships in #207 | pass |

## Acceptance criteria

- [x] A Move with zero uses cannot be selected.
- [x] The list shows that it is not available.
- [x] The other Moves with uses stay available.
- [x] No other Move is chosen by default.
- [x] The view or the record show the reason.

## References

- Epic #82 — Esqueleto de una batalla Gen 1
- User story #192 — Bloquear movimientos sin usos
- Task #205 — Excluir los movimientos sin puntos de la lista y la selección
- [Move availability rule](./204-move-availability.md)
- [Duelmon glossary](../../plugins/duelmon/CONTEXT.md)
