# Move availability rule

> Epic: #82 — Esqueleto de una batalla Gen 1
> User story: #192 — Bloquear movimientos sin usos
> Task: #204 — Definir la regla de disponibilidad por puntos y el mensaje de rechazo
> Blocked by: #191

## Scope and privacy

This change defines the single availability rule of the Duelmon plugin: a Move
is available only while its `movePp` record has uses left, and the player reads
`Move "<id>" has no uses left` when it does not. The rule reads the current uses
of the battle state, never the catalog maximum, and documents that Phase 2 has
no resource Move for a combatant left with no available Move.

It does not expose the available Move list or the combatant accessor (#205),
reject a declaration (#206), render the reason in the report (#207), or run the
product matrix (#208). It also does not restore PP, add items, berries, status
conditions, switching, or a default Move.

## Decisions

- **One rule for the list and the declaration.** `DuelmonMoveAvailability` owns
  both `isAvailable` and `unavailableReason`, so #205 and #206 can only read the
  same predicate and cannot drift apart.
- **The state decides, not the catalog.** Availability reads the current uses of
  the `movePp` record. A record at `0/25` is unavailable even though the catalog
  maximum is 25.
- **A missing record stays available.** Synthetic combats that predate Move PP
  keep working, matching the consumption rule from #201. Started combats always
  carry one record per known Move (#199).
- **No resource fallback.** When every Move reaches zero the rule reports each
  one as unavailable and invents nothing. The case is documented here and left
  for a later phase.
- **The message is player language.** The report and the rejection share the
  `no uses left` phrase, while the rejection names the Move so it stands alone.
- **The rule is deterministic.** It is a pure read of one record, so the same
  state always produces the same decision and reason without consuming
  randomness.

## Fixture and scenarios

The unit fixture is `ember-burst` at `0/25` or `25/25`, plus `tackle` at `35/35`
when two Moves are compared. The tests cover:

1. a Move with uses left is available;
2. a Move at zero is unavailable;
3. the current uses win over the catalog maximum;
4. one Move at zero does not affect another;
5. a Move without a record stays available;
6. a combat without Move PP keeps every Move available;
7. the rejection message names the Move and says it has no uses left;
8. an available Move has no reason;
9. the same state produces the same reason.

## Results

Executed on 2026-12-06:

| Command | Result |
| --- | --- |
| `bun test plugins/duelmon/tests/domain/combat/duelmon-move-availability.test.ts --conditions=development` | 9 pass, 0 fail, 11 expect() calls |
| `bun run test` | 737 pass, 0 fail, 3522 expect() calls, 70 files |
| `bun run typecheck` | Pass |
| `bun run lint:fix` | Pass |

| Acceptance criterion | Test or evidence | Result |
| --- | --- | --- |
| The availability rule is documented | Class JSDoc and the **Move Availability** glossary entry | pass |
| A Move is available only while it has uses left | `keeps a Move available while it has uses left`; `makes a Move unavailable when its current uses reach zero` | pass |
| The rejection message explains that no uses are left | `explains a rejection in player language` | pass |
| No resource Move is implemented | `keeps every Move available when the combat does not track Move PP` documents the only fallback; the rule returns no Move | pass |
| The rule is the same for the list and the declaration | One `DuelmonMoveAvailability` predicate consumed by both later leaves | pass |

## Acceptance criteria

- [x] The availability rule is documented.
- [x] A Move is available only if it has uses left.
- [x] The rejection message explains that no uses are left.
- [x] No resource Move is implemented.
- [x] The rule is the same for the list and the declaration.

## References

- Epic #82 — Esqueleto de una batalla Gen 1
- User story #192 — Bloquear movimientos sin usos
- Task #204 — Definir la regla de disponibilidad por puntos y el mensaje de rechazo
- [Move PP state](./198-move-pp-state.md)
- [Duelmon glossary](../../plugins/duelmon/CONTEXT.md)
