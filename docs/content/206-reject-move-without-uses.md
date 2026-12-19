# Reject a Move without uses

> Epic: #82 — Esqueleto de una batalla Gen 1
> User story: #192 — Bloquear movimientos sin usos
> Task: #206 — Rechazar una declaración con un movimiento sin puntos sin mutar el estado
> Blocked by: #204, #205

## Scope and privacy

This change rejects a declaration whose Move has no uses left. The rejection
happens in `DuelmonTurnDeclaration.validate`, before the turn orders anything,
so no action resolves, no PP is spent, and the combat and the random state stay
untouched. The same validation runs at the plugin boundary for a single
`useMove` resolution, so both entry points apply the same rule. The turn set also
stops reporting a submitted-but-rejected group as missing, so the rejection list
contains the real reason only.

It does not add the report marker (#207) or the product matrix (#208). It does
not restore PP, add items, berries, a resource Move, or a default Move.

## Decisions

- **The rejection lives in validation.** The rule runs where the actor, Move,
  and target are checked, not inside `UseMoveAction`; a declaration that never
  validates never reaches resolution. The turn service validates the set before
  it builds the order, so the failure cannot consume randomness.
- **The reason comes from the shared rule.** `DuelmonMoveAvailability` produces
  `Move "<id>" has no uses left`, the same rule the available Move list reads in
  #205. The failure reason is `rejected` and the path is `input.moveId`, which
  the turn boundary prefixes with `declarations.<index>`.
- **A rejected declaration is not "missing".** The turn set now records the
  group of every declaration that names a known actor before parsing it, and
  only reports a missing declaration for a group that submitted none. The old
  aggregation added `Missing declaration for group "<id>"` next to every
  rejection, which is false and not player language. A declaration without a
  known `actorId` keeps the missing error because no group can be attributed.
- **No fallback resolution.** A rejected turn returns a left result, so no other
  Move is declared or resolved and the caller keeps the original `Combat` and
  `RandomPocket`.
- **The previous tests are inverted.** The Move PP slice (#201, #203) pinned the
  old zero-use behaviour. Those tests now assert the rejection and the intact
  state, so the suite documents the new contract instead of the removed one.

## Fixture and scenarios

The fixture is the default start with `player-emberling`'s `ember-burst` set to
`0/25`; `tackle` stays at `35/35` and `aqua-burst` at `25/25`. The tests cover:

1. the single declaration is rejected with the reason, message, and path;
2. the combat primitives are unchanged after the rejection;
3. the other known Move still validates;
4. the plugin boundary rejects with `input.moveId`;
5. the turn service rejects with `declarations.0.input.moveId` and no false
   missing-declaration error;
6. the turn error list is identical on a second call (determinism);
7. the turn does not mutate the starting combat or its random state;
8. a declaration that still fails for another reason, including a malformed
   shape with a known actor, keeps its own error and no false missing-declaration
   error;
9. the previous zero-use product and action tests assert the rejection.

## Results

Executed on 2026-12-06:

| Command | Result |
| --- | --- |
| `bun test plugins/duelmon/tests/domain/turn/duelmon-turn-declaration.test.ts plugins/duelmon/tests/domain/turn/duelmon-turn-declarations.test.ts plugins/duelmon/tests/integration/turn-declaration-boundary.test.ts --conditions=development` | 38 pass, 0 fail, 134 expect() calls |
| `bun run test` | 747 pass, 0 fail, 3545 expect() calls, 70 files |
| `bun run typecheck` | Pass |
| `bun run lint:fix` | Pass |

| Acceptance criterion | Test or evidence | Result |
| --- | --- | --- |
| A declaration with zero uses is rejected | `rejects a known Move with no uses left`; `rejects a Move with no uses left at the resolver boundary` | pass |
| The rejection explains the reason | `Move "ember-burst" has no uses left` is asserted in the declaration and resolver tests | pass |
| The combat and the random state stay intact | `rejects a turn with a spent Move without mutating the combat or the random state` compares the primitives before and after | pass |
| No other Move is resolved by default | The turn returns a left result; the original primitives, including both `movePp` records, are unchanged | pass |
| The rejection is deterministic | The same turn is resolved twice and the error lists are equal | pass |

## Acceptance criteria

- [x] A declaration with zero uses is rejected.
- [x] The rejection explains the reason.
- [x] The combat and the random state stay intact.
- [x] No other Move is resolved by default.
- [x] The rejection is deterministic.

## References

- Epic #82 — Esqueleto de una batalla Gen 1
- User story #192 — Bloquear movimientos sin usos
- Task #206 — Rechazar una declaración con un movimiento sin puntos sin mutar el estado
- [Move availability rule](./204-move-availability.md)
- [Exclude Moves without uses](./205-exclude-unavailable-moves.md)
- [Duelmon glossary](../../plugins/duelmon/CONTEXT.md)
