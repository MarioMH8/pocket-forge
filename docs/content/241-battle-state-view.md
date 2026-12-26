# Gen 1 battle state in the combatant view

> Epic: #82 — Esqueleto de una batalla Gen 1
> User story: #232 — Ver el estado completo de la batalla
> Task: #241 — Exponer etapas y estado en la vista semántica de la criatura
> Blocked by: #239, #240

## Scope and privacy

This change exposes the Phase 3 battle state from `DuelmonCombatant`: one getter
per stat stage, the primary status, the sleep and toxic counters, and a
`statStages()` projection keyed by stat. The values are read from the same
combat snapshot the view already wraps; no parallel state is created.

It does not render the state (#242) or test the product scenarios (#243). It
does not apply stage changes or status conditions from a Move.

## Decisions

- **The view stays a projection.** The new getters read the combatant attribute
  map through `DuelmonCombatantAttributes`, the same object the base stats
  already use. `statStages()` maps the six individual attributes into the report
  order without storing a second copy.
- **The start remains the validation gate.** A started combat always carries a
  valid state, so the view does not re-validate in the normal path. An unknown
  status in a raw snapshot is a broken invariant and throws instead of being
  shown as `none`.
- **Saturation covers raw snapshots only.** A stage or counter outside its
  declared range is clamped when the view reads a snapshot hydrated without the
  start. The started state can never contain one because the start rejects it,
  so saturation keeps the projection total without weakening the start.
- **A missing state reads as the initial state.** The view falls back to zero
  stages, `none`, and zero counters for a snapshot created before Phase 3. The
  report and the history stay usable for those snapshots, matching the existing
  optional Move PP behavior.
- **The typed attribute record owns the shape.** `DuelmonCombatantAttributes`
  now lists the sixteen values the view exposes, so a missing read is a type
  error instead of a silently undefined property.

## Fixture and scenarios

The fixture is the started `emberling` combatant. The unit test uses the shared
`CombatantBuilder.withState` helper to replace individual attributes without
repeating the full start snapshot. It covers:

1. the initial stages, `none`, and zero counters from the started state;
2. non-zero stages, sleep status, and counters, including `statStages()`;
3. saturation of an out-of-range stage and counter;
4. the initial fallback for a snapshot without the Phase 3 attributes;
5. rejection of an unknown primary status;
6. the integration start scenario, which now checks the sixteen exposed
   attributes and the initial `none` status.

## Results

Executed on 2026-12-07:

| Command | Result |
| --- | --- |
| `bun test plugins/duelmon --conditions=development` | 530 pass, 0 fail, 2083 expect() calls, 44 files |
| `bun run test` | 777 pass, 0 fail, 3703 expect() calls, 72 files |
| `bun run typecheck` | Pass |
| `bun run lint:fix` | Pass |

| Acceptance criterion | Test or evidence | Result |
| --- | --- | --- |
| The view exposes the six stages | `exposes the six stages, the status, and the counters from the started state`; `exposes non-zero stages, status, and counters` | pass |
| The view exposes the status and its counters | `exposes non-zero stages, status, and counters` | pass |
| The view reads the battle state | The getters read the combatant attribute map; the started fixture is the real start snapshot | pass |
| Out-of-range values are rejected or saturated | `saturates a stage or counter outside the declared range`; the start rejects them in #240 | pass |
| No new mechanic is applied | No action code changed; the full suite stays green | pass |

## Review follow-up

The spec review found that a wrong-typed status was silently coerced to `none`
while an unknown string threw. The view now rejects any malformed or unknown
status, and the stage and counter reader rejects a wrong-typed value instead of
coercing it. The standards review found duplicated stage and counter readers;
both now read through one saturation rule. The internal attribute-key lists used
by the projection tests live in `tests/support/helpers/combat-state.accessors.ts`,
and the glossary records that a missing state reads as its initial value.

## Acceptance criteria

- [x] The view exposes the six stages.
- [x] The view exposes the status and its counters.
- [x] The view reads the battle state.
- [x] Out-of-range values are rejected or saturated.
- [x] No new mechanic is applied.

## References

- Epic #82 — Esqueleto de una batalla Gen 1
- User story #232 — Ver el estado completo de la batalla
- Task #240 — Inicializar etapas, estado y contadores en el arranque del combate
- Task #241 — Exponer etapas y estado en la vista semántica de la criatura
- [Combat plugin roadmap](../grill/0003-combat-plugin-roadmap.md) — Q9 and Q10
- [Duelmon glossary](../../plugins/duelmon/CONTEXT.md)
