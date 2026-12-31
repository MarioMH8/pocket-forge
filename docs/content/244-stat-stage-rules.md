# Gen 1 stat-stage rule

> Epic: #82 — Esqueleto de una batalla Gen 1
> User story: #233 — Aplicar cambios de características
> Task: #244 — Definir la aplicación de etapas, saturación y características afectadas

## Scope and privacy

This change defines the rule that turns the six stat stages into combat
effects: the saturation bounds, the Gen 1 multipliers, the effective battle
stat, and the combined accuracy check. It lives in the Duelmon plugin next to
the battle state schema that story #232 already introduced.

It does not resolve a Move, apply a stage change, emit an event, or record a
history entry. Those steps arrive with the following leaves of #233. It also
leaves primary status, secondary effects, and volatile states untouched.

## Decisions

- **Stages are read from the battle state, not stored twice.**
  `Gen1BattleState.STAGE_ATTRIBUTE_KEYS` already names the six attributes, so
  the rule only maps a stat to its key and never keeps its own copy of a stage.
- **Saturation belongs to the rule.** `apply(current, delta)` clamps to
  `[-6, +6]`. A change from `+5` by `+2` ends at `+6`; a change from `-5` by
  `-2` ends at `-6`. The battle state definitions keep validating the bounds
  when a combat starts.
- **The Gen 1 percentage table applies to attack, defense, special, and speed.**
  The stages use the original percentages, truncated after the division:

  | Stage | -6 | -5 | -4 | -3 | -2 | -1 | 0 | +1 | +2 | +3 | +4 | +5 | +6 |
  | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
  | Percentage | 25 | 28 | 33 | 40 | 50 | 66 | 100 | 150 | 200 | 250 | 300 | 350 | 400 |

  A stat of `100` at stage `-1` is `66`; the same stat at stage `+2` is `200`.
  The numerator and denominator stay separate because `floor` runs once, after
  the multiplication.
- **Accuracy and evasion combine before multiplying the Move accuracy.** The
  combined stage is `clamp(accuracyStage - evasionStage)` and its multiplier is
  `(3 + stage) / 3` for a non-negative stage and `3 / (3 - stage)` for a
  negative stage, from `1/3` at `-6` to `3` at `+6`. The effective accuracy is
  `clamp(floor(baseAccuracy * numerator / denominator), 1, 100)`.
- **A full-accuracy Move keeps skipping the draw.** The existing Phase 2 rule
  already skips the accuracy draw for a Move with `accuracy = 100` or
  `alwaysHits`; the stage rule does not override it. A 100-accuracy Move still
  never misses, even against a positive evasion stage, which matches the Gen 1
  behavior. A Move below 100 accuracy does feel the stages.
- **Dataset stat keys collapse into the six Gen 1 stats.** `spa` and `spd` both
  resolve to `special`, and `spe` resolves to `speed`, so a Move boost declared
  by the dataset maps to exactly one battle attribute.
- **Only integer stages and deltas are accepted.** A fractional value is
  rejected with `InvalidArgumentError` instead of being truncated silently,
  because a fractional stage would produce an effect the state cannot persist.
- **No objects, abilities, or transformations.** Those sources of stage changes
  stay outside the story, as the issue states.

## Fixture and scenarios

The unit test uses the exported rule values and literal expected numbers taken
from the Gen 1 table, not from the implementation:

1. the stage percentage table for the thirteen stages;
2. the effective stat with truncation;
3. the saturation of a delta at both bounds;
4. the clamp of an out-of-range stage;
5. the rejection of a fractional stage or delta;
6. the combined accuracy and evasion stage, saturated;
7. the accuracy multiplier for positive and negative stages;
8. the effective accuracy, clamped between 1 and 100;
9. the dataset stat mapping, including the special collapse;
10. the attribute key of each stat;
11. the recognition of the six stage attribute keys.

The rule is not yet reachable from a resolved Move, so the test exercises it
directly. The following leaves wire it into `useMove`, the turn order, the
accuracy check, and the history.

## Results

Executed on 2026-12-07:

| Command | Result |
| --- | --- |
| `bun test plugins/duelmon/tests/domain/combat/gen1-stat-stages.test.ts --conditions=development` | 11 pass, 0 fail, 49 expect() calls |
| `bun run test` | 795 pass, 0 fail, 3868 expect() calls, 74 files |
| `bun run typecheck` | Pass |
| `bun run lint` | Pass |

| Acceptance criterion | Test or evidence | Result |
| --- | --- | --- |
| The stage rule is documented | This record and the `Stat Stage` glossary entry | pass |
| Saturation from -6 to +6 is defined | `applies a delta and saturates it at the -6 and +6 bounds`; `clamps a stage to the declared range` | pass |
| The effect on damage, order, and accuracy is stated | Decisions table and formulas; `truncates the effective stat after applying the stage`; `resolves the effective accuracy and clamps it between 1 and 100` | pass |
| No primary status or secondary effects are included | The rule only reads and combines the six stages | pass |
| The rule is verifiable | `gen1-stat-stages.test.ts` | pass |

## Acceptance criteria

- [x] The stage rule is documented.
- [x] Saturation from -6 to +6 is defined.
- [x] The effect on damage, order, and accuracy is stated.
- [x] No primary status or secondary effects are included.
- [x] The rule is verifiable.

## References

- Epic #82 — Esqueleto de una batalla Gen 1
- User story #233 — Aplicar cambios de características
- Task #244 — Definir la aplicación de etapas, saturación y características afectadas
- Story #232 — Ver el estado completo de la batalla
- [Battle state schema](./239-battle-state-schema.md)
- [Duelmon glossary](../../plugins/duelmon/CONTEXT.md)
