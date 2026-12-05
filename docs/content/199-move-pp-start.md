# Move PP initialization

> Epic: #82 — Esqueleto de una batalla Gen 1
> User story: #191 — Ver y gastar puntos de poder
> Task: #199 — Inicializar los puntos de poder desde el catálogo en el arranque
> Blocked by: #198

## Scope and privacy

This change makes the Duelmon combat start produce the `movePp` battle
attribute for every combatant. It resolves each known Move through the catalog,
writes one `{ moveId, current, max }` record with `current` and `max` equal to
the catalog `pp`, and validates the records against the creature loadout in both
the content and primitives start paths.

It does not consume PP (#201), render it (#200), record it in the history
(#202), or block Moves without uses (#192). It also does not restore PP, add
items, berries, or resource Moves.

## Decisions

- **One record per known Move, in loadout order.** `DuelmonMovePp.fromMoves`
  maps the catalog Moves to records, so a combatant cannot start with a missing,
  duplicated, or invented Move entry.
- **The primitives path checks the maximum too.** The embedded `creature.moves`
  snapshot carries the catalog `pp`, so the start rejects a `movePp` maximum that
  disagrees with it.
- **The caller supplies the attribute catalog.** The start does not append the
  `movePp` definition itself: `DuelmonCombatStart.DEFINITIONS` ships the default
  bundle (Gen 1 stats, group subset, and `movePp`), so the composition edge has
  one value to inject. An out-of-date catalog fails instead of being silently
  widened.
- **An invalid loadout is still rejected through `Either`.** The PP factory is
  only called for a non-empty, unique loadout of at most four Moves. A larger or
  duplicated loadout falls back to an empty PP list so the normal `invalid-moves`
  validation reports the failure instead of the factory throwing.
- **Coverage errors are structured.** A missing, unknown, repeated, fractional,
  or over-maximum entry becomes `invalid-move-pp` with the
  `groups.<n>.combatants.<n>.attributes.movePp` path. A malformed attribute shape
  keeps the generic `invalid-attribute` reason from the attribute definition.
- **An empty loadout is still `missing-moves`.** The content path leaves
  `movePp` empty when no Move resolved, so the existing loadout validation
  reports the real failure instead of a second PP failure.

## Fixture and scenarios

The fixture is the start contract's default content: `emberling` with
`ember-burst` (`25 PP`) and `tackle` (`35 PP`), and `aquafin` with `aqua-burst`
(`25 PP`) and `tackle` (`35 PP`).

The tests cover:

1. the content start writes one record per known Move with the catalog maximum;
2. the record order matches the loadout and each Move appears once;
3. a duplicated loadout is still rejected through `Either`, never thrown;
4. a loadout above four Moves is still rejected through `Either`, never thrown;
5. the exported `DuelmonCombatStart.DEFINITIONS` bundle carries the PP definition;
6. the start accepts its own primitives and rejects a missing `movePp`;
7. missing and unknown Move entries are rejected;
8. repeated, over-maximum, fractional, and catalog-mismatched maximums are
   rejected;
9. the existing loadout, content, turn-order, and combat-start suites still pass
   with the new product state.

## Results

Executed on 2026-12-05:

| Command | Result |
| --- | --- |
| `bun test plugins/duelmon/tests/domain/start plugins/duelmon/tests/integration/combat-start.test.ts --conditions=development` | 75 pass, 0 fail, 341 expect() calls |
| `bun run test` | 708 pass, 0 fail, 3455 expect() calls, 68 files |
| `bun run typecheck` | Pass |
| `bun run lint:fix` | Pass |

| Acceptance criterion | Test or evidence | Result |
| --- | --- | --- |
| Every known Move starts with current and maximum uses | `initializes the Move PP from the catalog maximum` | pass |
| The values match the catalog | Same test compares against `DuelmonMove.pp`; the primitives path rejects a mismatched maximum | pass |
| The initial state is valid and serializable | The start builder round trip; `Combat.toPrimitives()` in the content test | pass |
| No Move is lost or duplicated | `keeps one Move PP record per known Move without duplicates`; `rejects a duplicated loadout without throwing` | pass |
| The start rejects invalid content | Missing, unknown, repeated, over-maximum, fractional, catalog-mismatched, and over-four-Move tests; all return `Either.left` | pass |

## Acceptance criteria

- [x] Every known Move starts with its current and maximum uses.
- [x] The values match the catalog.
- [x] The initial state is valid and serializable.
- [x] No Move is lost or duplicated.
- [x] The start rejects invalid content.

## References

- Epic #82 — Esqueleto de una batalla Gen 1
- User story #191 — Ver y gastar puntos de poder
- Task #199 — Inicializar los puntos de poder desde el catálogo en el arranque
- [Move PP state](./198-move-pp-state.md)
- [Duelmon glossary](../../plugins/duelmon/CONTEXT.md)
