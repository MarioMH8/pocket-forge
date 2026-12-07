# Gen 1 battle state initialization

> Epic: #82 — Esqueleto de una batalla Gen 1
> User story: #232 — Ver el estado completo de la batalla
> Task: #240 — Inicializar etapas, estado y contadores en el arranque del combate
> Blocked by: #239

## Scope and privacy

This change writes the Phase 3 battle state into every combatant when a Duelmon
combat starts. The content path composes the state definitions and writes the
documented initial values; the primitives path validates the same attributes
through the start definitions. The shared scenario builders now carry the
initial state so the rest of the plugin can read a complete combatant.

It does not expose the state in the semantic view (#241), render it (#242) or
test the product scenarios (#243). It also does not apply stage changes or
status conditions from a Move.

## Decisions

- **The initial bundle comes from one owner.** `Gen1BattleState.initialValues()`
  is the only source of the initial stages, status, and counters. The content
  path spreads it into the combatant attributes, so a new attribute cannot be
  added in one place and forgotten in another.
- **The start definitions ship the state schema.** `DuelmonCombatStart.DEFINITIONS`
  now composes the Gen 1 stats, the Gen 1 battle state, and `movePp`. A host
  that wired an older bundle fails validation instead of silently starting an
  incomplete combatant.
- **Both start paths require the initial state.** The attribute definitions
  accept any value inside their bounds, so a cross-attribute rule checks that
  every combatant starts with zero stages, `none`, and zero counters. A later
  snapshot is restored through `Combat.fromPrimitives`, not through the start
  contract.
- **Out-of-range values stay rejected.** A stage outside -6..+6, an unknown
  status, or a counter outside its range fails with the existing
  `invalid-attribute` reason and its attribute path. No saturation happens at
  the start.
- **The test builders carry the initial state.** The start fixture and the
  combatant fixture merge the initial bundle, so synthetic combats keep the same
  shape as the started combat without repeating the values in every test.

## Fixture and scenarios

The fixture is the default start content: `emberling` and `aquafin` at level 50
with the fixed seed. The tests cover:

1. the content start writes every initial stage, `status: 'none'`, and both
   zero counters on both combatants;
2. the started snapshot carries the Phase 3 attribute keys and no other
   combatant attribute;
3. the primitive start round trip keeps the complete state;
4. a missing stage is reported as `missing-attribute` with its path;
5. an out-of-range stage, an unknown status, and out-of-range sleep and toxic
   counters are reported as `invalid-attribute` with their paths.

## Results

Executed on 2026-12-07:

| Command | Result |
| --- | --- |
| `bun test plugins/duelmon/tests/domain/start plugins/duelmon/tests/integration/combat-start.test.ts --conditions=development` | 78 pass, 0 fail, 373 expect() calls |
| `bun run test` | 771 pass, 0 fail, 3683 expect() calls, 72 files |
| `bun run typecheck` | Pass |
| `bun run lint:fix` | Pass |

| Acceptance criterion | Test or evidence | Result |
| --- | --- | --- |
| Every combatant starts with the six stages at zero | `initializes the Gen 1 battle state on every combatant` | pass |
| Every combatant starts with `status: none` | `initializes the Gen 1 battle state on every combatant` | pass |
| The counters start at their defined value | `initializes the Gen 1 battle state on every combatant` | pass |
| The initial state is valid and serializable | `produces the same state twice and survives a round trip`; the started primitives equal the fixture | pass |
| No stage change or status is applied from a Move | No action code changed; `bun run test` keeps the Move tests green | pass |

## Review follow-up

The spec review required both start paths to enforce the initial values. The
start now checks every Phase 3 attribute against `Gen1BattleState.INITIAL_VALUES`
and reports `invalid-attribute` with its path when a combatant starts with a
stage, a status, or a counter. A later snapshot is restored through
`Combat.fromPrimitives`, and the test that previously accepted a later state now
pins the rejection.

## Acceptance criteria

- [x] Every combatant starts with the six stages at zero.
- [x] Every combatant starts with `status: none`.
- [x] The counters start at their defined value.
- [x] The initial state is valid and serializable.
- [x] No stage change or status is applied from a Move.

## References

- Epic #82 — Esqueleto de una batalla Gen 1
- User story #232 — Ver el estado completo de la batalla
- Task #239 — Definir el esquema de estado de la Fase 3
- Task #240 — Inicializar etapas, estado y contadores en el arranque del combate
- [Combat plugin roadmap](../grill/0003-combat-plugin-roadmap.md) — Q9 and Q10
- [Duelmon glossary](../../plugins/duelmon/CONTEXT.md)
