# Gen 1 battle state product tests

> Epic: #82 — Esqueleto de una batalla Gen 1
> User story: #232 — Ver el estado completo de la batalla
> Task: #243 — Probar inicialización, límites, serialización y visualización
> Blocked by: #239, #240, #241, #242

## Scope and privacy

This change adds the Phase 3 product scenarios for the battle state. The suite
starts from the real content contract and composes the real plugin, bindings,
rules, and mechanics. It proves the initial values, the report and history text,
the complete serialization round trip, the documented stage bounds, and the
absence of new mechanics in a damaging turn.

It does not implement stage or status mechanics; those arrive in stories #233
and #234. The non-zero state is written into a started snapshot through the
shared builder because no Move can reach it yet.

## Decisions

- **The product path is the start plus the report.** Every scenario begins with
  `CombatStartBuilder.started()`, the same content-to-state contract the app
  uses, and reads the state through the semantic view, the report, and the
  history.
- **Non-zero state is a controlled snapshot.** The builder writes the status,
  stages, and counters into the started primitives because the mechanics that
  produce them are deliberately out of scope. The record states that the
  scenario is not reachable through Move resolution in this story.
- **The bounds have two documented outcomes.** The start rejects a stage outside
  -6..+6 with `invalid-attribute`, while a raw snapshot hydrated without the
  start saturates on read. The scenario proves both and pins the report at `+6`.
- **The no-mechanics scenario runs a real turn.** A damaging turn resolves
  through the real turn service, and the scenario asserts that the stage,
  status, and counter state is identical before and after. This is the direct
  proof that the slice only represents the state.
- **Serialization is checked through both entry points.** The scenario restores
  the combat with `Combat.fromPrimitives`, validates it with
  `DuelmonCombatStart.create`, and round-trips the history primitives, so the
  complete state survives every supported recovery path.

## Fixture and scenarios

The fixture is the default `emberling` versus `aquafin` combat with the fixed
seed. The product suite covers:

1. both combatants start with zero stages, `none`, and zero counters;
2. a sleeping combatant with a `+2` attack stage and a toxic opponent render in
   the report, the start entry, and the complete history;
3. the state survives `Combat.fromPrimitives`, `DuelmonCombatStart.create`, and
   the history primitives round trip;
4. a `+7` stage is rejected at start, while a `+9` raw stage saturates to `+6`
   and renders as `+6`;
5. a resolved damaging turn leaves every stage, the status, and both counters
   unchanged.

## Results

Executed on 2026-12-07:

| Command | Result |
| --- | --- |
| `bun test plugins/duelmon/tests/integration/combat-state-product.test.ts --conditions=development` | 5 pass, 0 fail, 33 expect() calls |
| `bun run test` | 781 pass, 0 fail, 3761 expect() calls, 73 files |
| `bun run typecheck` | Pass |
| `bun run lint:fix` | Pass |

| Acceptance criterion | Test or evidence | Result |
| --- | --- | --- |
| Initial values test | `starts every combatant with zero stages, no status, and zero counters` | pass |
| -6..+6 bounds test | `rejects a stage outside -6..+6 at start and saturates it in a raw snapshot` | pass |
| Serialization test | `keeps the complete state through serialization and start validation` | pass |
| Report and history visualization test | `shows the status, counters, and stages in the report and the history` | pass |
| Results documented | This record with the executed commands and their counts | pass |

## Acceptance criteria

- [x] Initial values test.
- [x] -6..+6 bounds test.
- [x] Serialization test.
- [x] Report and history visualization test.
- [x] Results documented.

## References

- Epic #82 — Esqueleto de una batalla Gen 1
- User story #232 — Ver el estado completo de la batalla
- Task #242 — Mostrar etapas, estado y contadores en el reporte y el historial
- Task #243 — Probar inicialización, límites, serialización y visualización
- [Combat plugin roadmap](../grill/0003-combat-plugin-roadmap.md) — Q9 and Q10
- [Duelmon glossary](../../plugins/duelmon/CONTEXT.md)
