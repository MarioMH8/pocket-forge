# Stat-stage product scenarios

> Epic: #82 — Esqueleto de una batalla Gen 1
> User story: #233 — Aplicar cambios de características
> Task: #249 — Probar cambios, saturación, daño, orden, precisión e historial

## Scope and privacy

This change adds the product suite for the story: seven scenarios that start from
the real content contract, run the real turn service, plugin, action bindings,
and history, and prove the stage slice end to end. It also closes two gaps the
suite exposed: the combatant view lacked an `accuracyStage` getter, and the test
support could not give the opponent a different loadout.

It does not change the production behaviour of the stages. It does not cover
objects, abilities, transformations, primary status, secondary effects, or
volatile states.

## Decisions

- **Two turns per scenario, one control snapshot.** A stage-changing Move runs
  first; the next turn resolves against the real successor state. The control is
  that same successor with the stage put back to zero, so both turns share the
  random state and the difference in damage, order, or hit is attributable to the
  stage alone.
- **The accuracy scenario pins a seed.** `Sand Attack` lowers the opponent's
  accuracy before it uses `Ember Spark`, and seed `1` makes the plain 90 %
  accuracy hit while the lowered 60 % accuracy misses. Without a fixed seed the
  scenario would be flaky.
- **Growl proves the rival Attack, Swords Dance the user Attack.** Both compare
  the next turn's physical damage, the case the issue names.
- **Saturation is proved at both bounds.** `Swords Dance` at `+6` and `Growl` at
  `-6` leave the stage unchanged, emit no `attribute-modified` event, and add no
  history line.
- **The order scenario uses a faster opponent.** The opponent starts at Speed
  `100`; `Agility` raises the player from `70` to `140`, so the order flips on
  the next turn and the recorded effective speeds are `[140, 100]`.
- **The history and the no-status scenarios reuse the real `Growl` turn.** The
  entry carries the `attackStage` change, its text explains it, and the status,
  sleep counter, and toxic counter stay untouched; `Flare` is still rejected for
  its secondary effect.
- **Two support gaps are fixed with the suite.** `DuelmonCombatant` now exposes
  `accuracyStage` like every other stage, and `DuelmonCombatBuilder` gains
  `withCombatantMoves` so a scenario can give the opponent a specific loadout
  without rebuilding the combat by hand.

## Fixture and scenarios

The fixture is the real start content (`emberling` and `aquafin`) plus the
fixture Moves added by #245. The scenarios are:

1. `Growl` lowers the rival Attack and the next physical attack deals less
   damage;
2. `Swords Dance` raises the user Attack and the next physical attack deals more
   damage;
3. `+6` and `-6` saturate with no event and no history line;
4. `Agility` flips the order of the next turn;
5. `Sand Attack` turns a later hit into a miss with a pinned seed;
6. the history entry records the stage and explains it;
7. no status or secondary effect is applied, and `Flare` is still rejected.

## Results

Executed on 2026-12-07:

| Command | Result |
| --- | --- |
| `bun test plugins/duelmon/tests/integration/stage-changes-product.test.ts --conditions=development` | 7 pass, 0 fail, 23 expect() calls |
| `bun run test` | 834 pass, 0 fail, 3970 expect() calls, 76 files |
| `bun run typecheck` | Pass |
| `bun run lint:ci` | Pass |

| Acceptance criterion | Test or evidence | Result |
| --- | --- | --- |
| A stage change resolves without damage | `Growl` and `Swords Dance` scenarios spend PP and change the stage with the target HP untouched by the Status Move | pass |
| The change reaches the right combatant | The self Move changes the player, the foe Move changes the opponent | pass |
| Stages stay inside -6..+6 | `saturates a stage at +6 and -6 without recording a change` | pass |
| Attack, Defense, and Special change the damage | The damage comparisons of both attack scenarios, plus the unit-level defense and special cases from #247 | pass |
| Speed changes the order | `changes the turn order with the Speed stage of Agility` | pass |
| Accuracy and evasion change the hit check | `changes the hit check with the lowered accuracy of Sand Attack` | pass |
| The history explains the change | `explains the stage change in the history` | pass |
| No status or secondary effect is applied | `applies no status or secondary effect with a stage change` | pass |

## Acceptance criteria

- [x] Up and down tests.
- [x] Saturation test.
- [x] Damage effect test.
- [x] Order and accuracy effect tests.
- [x] History test.
- [x] Results documented.

## References

- Epic #82 — Esqueleto de una batalla Gen 1
- User story #233 — Aplicar cambios de características
- Task #249 — Probar cambios, saturación, daño, orden, precisión e historial
- [Stage history](./248-stage-history.md)
- [Duelmon glossary](../../plugins/duelmon/CONTEXT.md)
