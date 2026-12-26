# Phase 2 accuracy resolution

> Epic: #82 — Esqueleto de una batalla Gen 1
> User story: #190 — Permitir que los movimientos fallen
> Task: #195 — Asegurar la resolución de acierto/fallo: sin daño ni efectos en fallo

## Scope and privacy

This change closes the Phase 2 resolution guarantees for a miss. The production
path already existed in `Gen1UseMoveMechanics` and `UseMoveAction`; this leaf
adds the integration coverage that proves it and the test support needed to
declare the missable content Move.

The review follow-up also makes a numeric accuracy of `100` skip the accuracy
draw, because such a Move cannot fail in Phase 2 and must not burn the roll. The
change does not touch the history text, PP, status effects, stat stages, or
switching. The miss payload in the history belongs to #196.

## Decisions

- **Missability is exercised through the real turn service.** The scenarios use
  `TurnOrderScenarioBuilder`, which composes the real plugin, bindings, rules,
  and `Gen1UseMoveMechanics`; no resolver double replaces the miss branch.
- **The miss seed is fixed.** `ember-spark` has accuracy `90`. Seed `4` fails
  the first accuracy draw and seed `42` passes it, so hit and miss are
  reproducible from the same starting point.
- **Full accuracy skips the draw in Phase 2.** `shade` has numeric accuracy
  `100` without the `alwaysHits` flag. In Phase 2 it cannot fail, so
  `Gen1UseMoveMechanics` skips the accuracy draw; Phase 3 re-evaluates the rule
  when accuracy and evasion stages arrive.
- **The scenario setup is owned by a fixture class.** `TurnOrderScenarioBuilder`
  exposes `accuracyCombat`, so the resolution and product suites share the
  fast-player setup instead of declaring a loose helper.
- **Stages are checked as inert data.** `accuracyStage: -6` on the attacker and
  `evasionStage: 6` on the defender are written into the snapshot through the
  test builder, and the result must match the unstaged scenario. Phase 3 owns
  the real stage calculation.

## Fixture and scenarios

The fixture is the started Phase 2 combat with emberling at Speed `100` and
aquafin at Speed `70`, so the player's accuracy draw is the first draw of the
turn. The player declares `ember-spark`; the opponent declares `aqua-burst`,
which always hits.

The scenarios are:

1. a miss deals no damage, applies no faint, and leaves the combat active;
2. the opponent's action still resolves after the miss;
3. the same Move hits normally with a passing seed;
4. the accuracy draw advances the combat random state and the successor combat
   keeps it;
5. the same start and declarations reproduce actions, events, and combat;
6. accuracy and evasion stages do not change the result;
7. a full-accuracy Move without the `alwaysHits` flag does not consume the
   accuracy draw.

## Results

Executed on 2026-12-05:

| Command | Result |
| --- | --- |
| `bun test plugins/duelmon/tests/integration/accuracy-resolution.test.ts plugins/duelmon/tests/domain/action/use-move/use-move.action.test.ts --conditions=development` | 25 pass, 0 fail, 108 expect() calls |
| `bun run test` | 675 pass, 0 fail, 3314 expect() calls, 65 files |
| `bun run typecheck` | Pass |
| `bun run lint:fix` | Pass |

| Acceptance criterion | Test or evidence | Result |
| --- | --- | --- |
| A miss applies no damage or effects | `applies no damage or faint when the move misses` | pass |
| A miss does not weaken the creature | Same test checks the target HP and the active combat | pass |
| The other turn action still resolves | `resolves the other action after the first move misses` | pass |
| The random state advances and is kept | `advances the random state for the miss and keeps it in the successor combat` | pass |
| The same start and decisions produce the same result | `produces the same result from the same start and declarations` | pass |
| No accuracy or evasion stages are applied | `does not apply accuracy or evasion stages` | pass |
| Full accuracy does not consume the draw | `skips the accuracy draw for a full-accuracy move without alwaysHits` | pass |

## Acceptance criteria

- [x] A miss applies no damage or effects.
- [x] A miss does not weaken the creature.
- [x] The other turn action still resolves.
- [x] The random state advances and is kept.
- [x] The same start and decisions produce the same result.
- [x] Accuracy and evasion stages are not applied.

## References

- Epic #82 — Esqueleto de una batalla Gen 1
- User story #190 — Permitir que los movimientos fallen
- Task #195 — Asegurar la resolución de acierto/fallo
- [Phase 2 accuracy and miss flow](./193-accuracy-miss-flow.md)
- [Phase 2 accuracy content](./194-accuracy-content.md)
- [Duelmon glossary](../../plugins/duelmon/CONTEXT.md)
