# Move availability product tests

> Epic: #82 — Esqueleto de una batalla Gen 1
> User story: #192 — Bloquear movimientos sin usos
> Task: #208 — Probar cero puntos, otros movimientos, rechazo y estado intacto
> Blocked by: #204, #205, #206, #207

## Scope and privacy

This change adds the product test matrix for the Phase 2 Move Availability
slice. Every scenario starts from the real content contract and composes the
real `DuelmonCombatPlugin`, action bindings, rules, and `Gen1UseMoveMechanics`.
The spent uses are set on the started snapshot through the shared builder so the
scenario reaches zero without running the Move 25 times.

It does not change production behaviour. It documents the no-available-Move case
instead of implementing a resource Move.

## Fixture and scenarios

The default start is `emberling` with `ember-burst` (`25/25`) and `tackle`
(`35/35`) against `aquafin` with `aqua-burst` (`25/25`) and `tackle` (`35/35`).
`ember-burst` is set to `0/25` for the spent scenarios, and both player Moves are
set to zero for the no-resource scenario.

The suite covers:

1. a Move with zero uses is not selectable;
2. the other Move stays available and both stay in the full list;
3. a declaration of the spent Move is rejected with exactly one error,
   `Move "ember-burst" has no uses left`, through the shared failure formatting;
4. the combat and the random state are intact, and the same rejection repeats;
5. no other Move resolves by default;
6. the other Move resolves when declared explicitly, spending one use;
7. the report and the history start entry mark the spent Move;
8. with every player Move spent, the available list is empty, a declaration is
   still rejected with the same reason, and no resource Move appears.

Failures are pinned exactly through `CombatAccessors.failureIds`, so a false
extra error (for example a missing declaration that was actually submitted)
would fail the suite instead of passing a `toContainEqual` check.

## Results

Executed on 2026-12-06:

| Command | Result |
| --- | --- |
| `bun test plugins/duelmon/tests/integration/move-availability-product.test.ts --conditions=development` | 8 pass, 0 fail, 21 expect() calls |
| `bun run test` | 758 pass, 0 fail, 3570 expect() calls, 71 files |
| `bun run typecheck` | Pass |
| `bun run lint:fix` | Pass |

| Acceptance criterion | Test or evidence | Result |
| --- | --- | --- |
| A Move with zero uses cannot be selected or declared | `does not let a Move with zero uses be selected`; `rejects a declaration of the spent Move with a clear message` | pass |
| The rejection explains that no uses are left and does not change the state | `leaves the combat and the random state intact after the rejection` | pass |
| No other Move is chosen by default | `does not resolve another Move by default`; `resolves the other Move when it is declared explicitly` | pass |
| The other Moves with uses stay available | `keeps the other Moves with uses available and listed`; the explicit `tackle` turn spends one use | pass |
| The view or the record shows that the Move is unavailable | `marks the spent Move in the report and the history` | pass |
| No resource Move is implemented | `rejects every declaration and invents no resource Move when no Move is available`; documented in the record | pass |
| The rejection is deterministic and consumes no randomness | The same turn is resolved twice with equal failures, and the random pocket is inside the unchanged primitives | pass |

## Acceptance criteria

- [x] A Move with zero uses cannot be selected or declared.
- [x] The rejection explains that no uses are left and does not change the state.
- [x] No other Move is chosen by default.
- [x] The other Moves with uses stay available.
- [x] The view or the record shows that the Move is unavailable.
- [x] No resource Move is implemented for the case with no available Move.
- [x] The rejection is deterministic and consumes no randomness.

## References

- Epic #82 — Esqueleto de una batalla Gen 1
- User story #192 — Bloquear movimientos sin usos
- Task #208 — Probar cero puntos, otros movimientos, rechazo y estado intacto
- [Move availability rule](./204-move-availability.md)
- [Reject a Move without uses](./206-reject-move-without-uses.md)
- [Show a Move without uses](./207-show-unavailable-move.md)
- [Duelmon glossary](../../plugins/duelmon/CONTEXT.md)
