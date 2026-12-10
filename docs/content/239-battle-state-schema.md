# Gen 1 battle state schema

> Epic: #82 — Esqueleto de una batalla Gen 1
> User story: #232 — Ver el estado completo de la batalla
> Task: #239 — Definir el esquema de estado de la Fase 3

## Scope and privacy

This change defines the Phase 3 combatant state in the Duelmon plugin: the six
stat stages, the single primary status, and the sleep and toxic counters. It
adds the required attribute definitions with their bounds and initial values,
the status vocabulary, and a validation helper, all in the neutral attribute
system.

It does not write the state into the combat start (#240), expose it in the view
(#241), render it (#242) or test the product scenarios (#243). It also does not
apply stage changes or status conditions from a Move; those mechanics belong to
stories #233 and #234.

## Decisions

- **Stages are individual numeric attributes.** `attackStage`, `defenseStage`,
  `specialStage`, `speedStage`, `accuracyStage`, and `evasionStage` are flat
  numbers in the -6..+6 range with initial value zero, following the roadmap
  decision Q9. A nested record would complicate every stage write.
- **The primary status is one enum.** `status` holds `none`, `burn`, `freeze`,
  `paralysis`, `poison`, `sleep`, or `toxic`, with `none` as the initial value,
  following Q10. A combatant can never carry two primary statuses at once.
- **Only toxic has an escalation counter.** `toxicCounter` starts at zero and
  is bounded by the Gen 1 residual ceiling of fifteen. Ordinary poison has no
  counter because its damage does not scale.
- **Sleep turns start at zero and are bounded by the Gen 1 duration.** The
  counter reaches at most seven; the draw that starts sleep arrives with story
  #234, so the initial state must be a valid zero.
- **Every attribute is required with a declared initial value.** The combat
  start owns writing the values, so a snapshot cannot silently omit one. The
  definitions still carry the same defaults so `AttributeMap.create` accepts a
  detached initial bundle.
- **Out-of-range values are rejected by the schema.** The definitions enforce
  the stage, sleep, and toxic bounds when a combat is created; the view
  saturation rule arrives with #241.
- **The state stays serializable.** Values are numbers and one string, so no
  custom serializer is needed and the combat primitives keep the state intact.

## Fixture and scenarios

The unit test uses the exported definitions and a literal initial bundle. It
covers:

1. the six stage definitions with their keys, type, required flag, bounds, and
   zero initial value;
2. the status enum with its vocabulary and `none` initial value;
3. the sleep and toxic counter definitions and bounds;
4. the composed definition bundle and its key order;
5. the initial values;
6. validation through `AttributeMap.create` and a serialization round trip;
7. stage boundary acceptance and out-of-range rejection;
8. unknown status and counter rejection;
9. isolation of the returned initial values;
10. recognition of the Gen 1 primary statuses.

The schema is not yet reachable from a started combat, so the test exercises the
definitions directly instead of the product path. Story #240 wires it into the
start.

## Results

Executed on 2026-12-07:

| Command | Result |
| --- | --- |
| `bun test plugins/duelmon/tests/domain/combat/gen1-battle-state.test.ts --conditions=development` | 10 pass, 0 fail, 83 expect() calls |
| `bun run test` | 768 pass, 0 fail, 3653 expect() calls, 72 files |
| `bun run typecheck` | Pass |
| `bun run lint:fix` | Pass |

| Acceptance criterion | Test or evidence | Result |
| --- | --- | --- |
| Six stages from -6 to +6 are defined | `defines the six stat stages in the -6..+6 range with zero as initial value`; `accepts the stage boundaries and rejects values outside them` | pass |
| The primary status enum is defined | `defines one primary status with the Gen 1 values and none as initial value` | pass |
| The sleep and toxic counters are defined | `defines the sleep turns and toxic counter with their initial values` | pass |
| The initial values are documented | `starts every combatant with zero stages, no status, and zero counters`; the definitions carry the same defaults | pass |
| The state is serializable | `is validated by the attribute schema and survives serialization` | pass |

## Review follow-up

The standards review found duplicated module/class constants and unused public
statics. The schema now builds the six stage definitions from one helper and
exposes only the definitions, keys, stats, and initial values its consumers
read; the bounds stay in the definitions. No behavior changed and the unit test
still passes.

## Acceptance criteria

- [x] The six stages from -6 to +6 are defined.
- [x] The primary status enum is defined.
- [x] The sleep and toxic counters are defined.
- [x] The initial values are documented.
- [x] The state is serializable.

## References

- Epic #82 — Esqueleto de una batalla Gen 1
- User story #232 — Ver el estado completo de la batalla
- Task #239 — Definir el esquema de estado de la Fase 3
- [Combat plugin roadmap](../grill/0003-combat-plugin-roadmap.md) — Q9 and Q10
- [Duelmon glossary](../../plugins/duelmon/CONTEXT.md)
