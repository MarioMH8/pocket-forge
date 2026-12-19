# Gen 1 battle state product tests

> Epic: #82 — Esqueleto de una batalla Gen 1
> User story: #232 — Ver el estado completo de la batalla
> Task: #243 — Probar inicialización, límites, serialización y visualización
> Blocked by: #239, #240, #241, #242

## Scope and privacy

This change adds the Phase 3 product scenarios for the battle state. The suite
starts from the real content contract and composes the real plugin, bindings,
rules, and mechanics. It proves the initial values, the report and history text,
the complete serialization round trip, the documented stage bounds, the
follow-up content, and the absence of new mechanics both in a damaging turn and
in the moves the Phase 2 policy still rejects.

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
- **The fixture carries the follow-up content.** `growl` declares an attack
  stage change and `flare` declares a burn secondary, so stories #233 and #234
  have one move of each kind to exercise. The catalog test pins the `growl`
  boosts, and the rejection scenario loads both into a combatant even though the
  Phase 2 policy still rejects them.
- **The bounds have two documented outcomes.** The start rejects a stage outside
  -6..+6 with `invalid-attribute`, while a raw snapshot hydrated without the
  start saturates on read. The scenario proves both signs and pins the reports
  at `+6` and `-6`.
- **The no-mechanics scenarios run the real turn service.** A damaging turn
  resolves and the scenario asserts that the stage, status, and counter state is
  identical before and after. A Status move and a move with a secondary effect
  are rejected at the declaration boundary before they can apply anything. This
  is the direct proof that the slice only represents the state.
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
3. the initial state validates through `DuelmonCombatStart.create`, a later
   state restores through `Combat.fromPrimitives`, the start rejects that later
   state, and the history primitives round trip;
4. a `+7` and a `-7` stage are rejected as out of bounds, a raw `-6` stage stays
   `-6`, and raw `+9` and `-9` stages saturate to `+6` and `-6`;
5. `growl` and `oath` as Status moves and `flare` with a secondary effect are
   rejected before any state can change;
6. a resolved damaging turn leaves every stage, the status, and both counters
   unchanged.

## Results

Executed on 2026-12-07:

| Command | Result |
| --- | --- |
| `bun test plugins/duelmon/tests/integration/combat-state-product.test.ts --conditions=development` | 6 pass, 0 fail, 52 expect() calls |
| `bun run test` | 784 pass, 0 fail, 3819 expect() calls, 73 files |
| `bun run typecheck` | Pass |
| `bun run lint:fix` | Pass |

| Acceptance criterion | Test or evidence | Result |
| --- | --- | --- |
| Initial values test | `starts every combatant with zero stages, no status, and zero counters` | pass |
| -6..+6 bounds test | `rejects a stage outside -6..+6 at start and saturates it in a raw snapshot` | pass |
| Serialization test | `keeps the complete state through serialization and start validation` | pass |
| Report and history visualization test | `shows the status, counters, and stages in the report and the history` | pass |
| Results documented | This record with the executed commands and their counts | pass |

## Review follow-up

The standards review found that the no-mechanics scenario returned early when
the turn failed, so the proof could pass without assertions; it now throws. The
spec review asked for both bound directions and for evidence that the slice
cannot leak a status: the suite now rejects `+7` and `-7`, accepts `-6`,
saturates `+9` and `-9`, and proves that a Status move and a move with a
secondary effect are rejected at the declaration boundary with the state
unchanged. The fixture now carries `growl` for the stage-changing content and
keeps `flare` for the status-applying content required by stories #233 and #234.
The second spec pass required the primitive start to reject later values and a
stage-change rejection: the serialization scenario now validates the initial
state through the start, restores a later state through `Combat.fromPrimitives`,
asserts the start rejects that later state, and the rejection scenario includes
`growl` with its stages unchanged.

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
