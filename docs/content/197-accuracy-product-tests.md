# Phase 2 accuracy product tests

> Epic: #82 — Esqueleto de una batalla Gen 1
> Parent story: #190 — Permitir que los movimientos fallen
> Task: #197 — Probar acierto, fallo, siempre acierta, estado aleatorio, repetibilidad e historial
> Blocked by: #193, #194, #195, #196.

## Scope and privacy

This document records the product test matrix for the Phase 2 accuracy slice and
its results. The tests start from the real content contract and compose the real
Duelmon plugin, action bindings, composition and knockout rules, and
`Gen1UseMoveMechanics`.

The suite lives in
[`plugins/duelmon/tests/integration/accuracy-product.test.ts`](../../plugins/duelmon/tests/integration/accuracy-product.test.ts).
No double replaces the plugin, the actions, the mechanics, or the recording.

## Fixture

The starting combat is the Phase 2 emberling (Speed `100`, HP `99`) against
aquafin (Speed `70`, HP `104`) with seed `4` or `42`. The player declares
`ember-spark`, the content Move with accuracy `90`; the opponent declares
`aqua-burst`, which always hits and activates second because it is slower.

- Seed `4` fails the first accuracy draw: the player misses.
- Seed `42` passes it: the player hits.
- The always-hitting comparison uses `ember-burst` at the same seed `42`.
- The full-accuracy comparison uses `shade`, which has numeric accuracy `100`
  without the `alwaysHits` flag.

Because the faster player acts first and the priorities are equal, the player's
accuracy draw is the first draw of the turn. The low-HP miss scenario rewrites
the opponent's HP to `1` before resolving, so a zero-damage miss cannot faint it
by accident.

## Scenarios

| Scenario | What it proves |
| --- | --- |
| Hit | `ember-spark` passes the draw, deals damage, reports effectiveness, and records `move-used`. |
| Miss | `ember-spark` fails the draw, deals no damage, carries no effectiveness, and records `move-missed`. |
| Low-HP miss | A miss against a target at `1` HP leaves it at `1`, keeps the combat active, and records no faint. |
| Always hits | `ember-burst` and full-accuracy `shade` consume only the 217–255 damage factor; the final random state matches two damage draws, not an accuracy draw. |
| Random state | A miss advances the state for the accuracy draw, the following action continues from it, and the successor Combat keeps it. |
| Repeatability | The same start and declarations produce the same actions, events, and combat without mutating the input. |
| Other action | After the first action misses, the opponent still acts and damages the player. |
| History | The miss entry carries `missed: true`, no damage or effectiveness, and `It missed.`; no faint is invented. |
| No Phase 3 | `accuracyStage` and `evasionStage` do not change the miss, the events, or the HP. |

The supported Phase 2 content has no primary status, stat-stage, or secondary
effect, so the miss scenarios prove no damage and no faint rather than
suppressing a concrete effect. The miss reasoning returns before any effect
path, and effect-bearing Moves remain outside Phase 2.

## Coverage map

| Acceptance criterion | Test |
| --- | --- |
| Hit test | `hits with a move below full accuracy and applies its normal damage` |
| Miss without damage or effects | `misses without damage or effects` |
| Miss cannot faint a low-HP target | `keeps a low-HP target standing when the move misses` |
| Always-hits test without a draw | `does not consume an accuracy draw for an always-hitting or full-accuracy move` |
| Random state and repeatability | `advances the random state for the accuracy draw and keeps it in the combat`, `reproduces the same hit, miss, and final state from the same start and declarations` |
| Miss history | `explains the miss in the history and records no damage` |
| Another action after a miss | `resolves the other action when the first move misses` |
| No Phase 3 stages | `does not apply accuracy or evasion stages` |
| Results documented | This record |

## Results

Executed on 2026-12-05:

| Command | Result |
| --- | --- |
| `bun test plugins/duelmon/tests/integration/accuracy-product.test.ts --conditions=development` | 9 pass, 0 fail, 58 expect() calls |
| `bun run test` | 690 pass, 0 fail, 3408 expect() calls, 67 files |
| `bun run typecheck` | Pass |
| `bun run lint:fix` | Pass |

## Acceptance criteria

- [x] Hit test.
- [x] Miss test without damage or effects.
- [x] Always-hits test without a draw.
- [x] Random state and repeatability test.
- [x] Miss history test.
- [x] Results documented.

## References

- [Epic #82 — Esqueleto de una batalla Gen 1](https://github.com/MarioMH8/pocket-forge/issues/82)
- Parent story #190 — Permitir que los movimientos fallen.
- Task #197 — Probar acierto, fallo, siempre acierta, estado aleatorio, repetibilidad e historial.
- [Phase 2 accuracy and miss flow](./193-accuracy-miss-flow.md).
- [Phase 2 accuracy content](./194-accuracy-content.md).
- [Phase 2 accuracy resolution](./195-accuracy-resolution.md).
- [Phase 2 accuracy history](./196-accuracy-history.md).
- [Duelmon glossary](../../plugins/duelmon/CONTEXT.md).
