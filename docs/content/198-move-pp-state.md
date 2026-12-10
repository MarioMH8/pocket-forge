# Move PP state

> Epic: #82 — Esqueleto de una batalla Gen 1
> User story: #191 — Ver y gastar puntos de poder
> Task: #198 — Definir el estado movePp por criatura y movimiento y su serialización

## Scope and privacy

This change defines the `movePp` battle attribute and its semantic value in the
Duelmon plugin. It adds the attribute definition, the closed record
`{ moveId, current, max }`, parsing from and serialization to plain records, a
catalog-backed factory that reads each Move maximum, and the consistency rules
the state owns.

It does not wire the definition into the combat start, initialize the attribute
there (#199), render it (#200), consume it (#201), record it in the history
(#202), or block Moves without uses (#192). It also does not restore PP, add
items, berries, or resource Moves.

## Decisions

- **One explicit record per known Move.** The array is keyed by `moveId`, not by
  position, so it does not drift when a loadout changes. `DuelmonMovePp.fromMoves`
  reads the catalog `pp` as the maximum and initializes `current` to it, so the
  state factory cannot invent a maximum. The combat start wiring that calls it is
  #199.
- **The record is a closed attribute value.** `moveId`, `current`, and `max` are
  the only fields; the attribute definition rejects undeclared fields, extra
  records beyond a four-Move loadout, and values outside the Gen 1 PP range.
- **The value object validates cross-field invariants.** The attribute schema
  cannot see that a Move repeats or that `current` exceeds `max`, so
  `DuelmonMovePp.fromPrimitives` rejects both before the state is used.
- **Serialization returns detached plain records.** `toPrimitives()` copies the
  records, so callers cannot mutate the value through the returned array. The
  state is plain data, so the combat snapshot that carries it stays serializable.
- **Uses are whole numbers.** The attribute range accepts any number, so the
  value object rejects fractional `current` or `max` before the state is used.

## Fixture and scenarios

The domain test uses two literal records: `ember-burst` at `25/25` and `tackle` at
`17/35`. It covers:

1. the definition key, type, required flag, list bound, and record fields;
2. hydration and serialization round trip;
3. a catalog-backed factory that keeps one record per known Move and its maximum;
4. lookup by Move identifier;
5. reading from a combatant attribute map;
6. isolation from returned primitives;
7. a repeated Move rejection;
8. `current` above `max` rejection;
9. fractional uses rejection;
10. a malformed record and a missing attribute rejection.

## Results

Executed on 2026-12-05:

| Command | Result |
| --- | --- |
| `bun test plugins/duelmon/tests/domain/combat/duelmon-move-pp.test.ts --conditions=development` | 10 pass, 0 fail, 17 expect() calls |
| `bun run typecheck` | Pass |
| `bun run lint:fix` | Pass |

| Acceptance criterion | Test or evidence | Result |
| --- | --- | --- |
| The state defines one record per known Move | `builds one record per known Move from the catalog maximum`; the array definition | pass |
| Each record includes the Move, current, and maximum | `defines one required record per Move with its current and maximum uses`; hydration test | pass |
| The state is serializable and reproducible | `hydrates plain records and serializes them back`; `does not expose its internal records` | pass |
| The maximum comes from the catalog | `builds one record per known Move from the catalog maximum` reads `DuelmonMove.pp` | pass |
| No parallel model outside the battle state | `movePp` is a plain attribute value validated by its definition | pass |

## Acceptance criteria

- [x] The state defines one record per known Move.
- [x] Each record includes the Move, current uses, and maximum.
- [x] The state is serializable and reproducible.
- [x] The maximum is read from the catalog by the state factory.
- [x] No parallel model is created outside the battle state.

## References

- Epic #82 — Esqueleto de una batalla Gen 1
- User story #191 — Ver y gastar puntos de poder
- Task #198 — Definir el estado movePp por criatura y movimiento y su serialización
- [Combat plugin roadmap](../grill/0003-combat-plugin-roadmap.md) — Q11
- [Duelmon glossary](../../plugins/duelmon/CONTEXT.md)
