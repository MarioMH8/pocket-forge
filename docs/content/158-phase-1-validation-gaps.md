# Cerrar los huecos de validación de contenido y estado de la Fase 1

> Epic: #82 — Esqueleto de una batalla Gen 1
> Related user stories: #83 — Empezar un combate uno contra uno; #105 — Elegir un movimiento; #122 — Resolver el orden por velocidad
> Task: #158 — Cerrar los huecos de validación de contenido y estado de la Fase 1

## Scope and privacy

This change hardens the Duelmon Combat start and turn boundaries. It lives in
`@pocket-forge/duelmon` and the dataset vocabulary in
`@pocket-forge/duelmon-dataset`; it does not change the neutral Combat core, the
damage formula, the speed order, the history format, or the five Phase 1 demo
moves.

The generated dataset is private and is never committed or distributed. The
fixture mirrors the selected rows plus the unsupported rows needed to exercise
the validation boundary.

## Problem

The Phase 1 audit found three validation gaps:

1. `Phase1MoveConstraints` only inspected the captured shape of a Move. The
   dataset does not capture every unique effect, so fixed-damage, locked-turn,
   and other unique Moves could start and then be simulated with the normal
   formula.
2. `DuelmonCombatStart` checked group and combatant id uniqueness, but not
   `creature.id` uniqueness.
3. The catalog discarded the Move `target`, so a self-target, ally-target, or
   scripted Move could be declared against the opponent and resolved as a single
   target without saying so.

## Decisions

- **Explicit Phase 1 content allowlist.** Only `tackle`, `ember-burst`,
  `aqua-burst`, `leaf-lash`, and `shade` are accepted. The dataset lacks complete
  metadata for every unique effect, so an allowlist is safer than a heuristic on
  `power` or flags. A later phase replaces it with complete coverage metadata.
- **Neutral Move Target mapping.** The dataset keeps its raw Showdown target,
  and the catalog maps it to the neutral vocabulary from the roadmap Q13:
  `self`, `singleOpponent`, `anyOpponent`, `allOpponents`, `allAdjacent`,
  `ownSide`, `randomOpponent`, and `scripted`.
- **Phase 1 only accepts `singleOpponent`.** Multi-target selectors are not
  needed for the one-versus-one slice; self, own-side, and scripted targets are
  rejected instead of being reinterpreted against the opponent.
- **Duplicate Creature ids are rejected at the snapshot boundary.** This keeps
  the existing `create` path and the `fromContent` path consistent with the
  state contract.

## Fixture and scenarios

The fixture adds the unsupported Moves used by the tests:

- Fixed damage: `dragonrage`, `nightshade`, `psywave`, `seismictoss`.
- Locked turns and unique behavior: `petaldance`, `rage`, `thrash`.
- Unsupported target: `self-bash` (`target: 'self'`).

The five supported Moves and the Emberling/Aquafin demo remain unchanged.

## Results

Executed on 2026-12-04:

| Command | Result |
| --- | --- |
| `bun test plugins/duelmon --conditions=development` | 403 pass, 0 fail, 1698 expect() calls, 35 files |
| `bun test plugins/duelmon-dataset --conditions=development` | 16 pass, 0 fail, 39 expect() calls, 2 files |
| `bun run test` | 652 pass, 0 fail, 3329 expect() calls, 63 files |
| `bun run typecheck` | Pass |
| `bun run lint:ci` | Pass |

| Acceptance criterion | Test or evidence | Result |
| --- | --- | --- |
| Move outside the Phase 1 content set is rejected at the start | `duelmon-combat-start.content.test.ts` | Pass |
| Move outside the Phase 1 content set is rejected at the turn boundary | `duelmon-turn-declarations.test.ts`, `duelmon-combat-turn.test.ts` | Pass |
| Self-target Move is rejected, not reinterpreted | `phase-1-move.constraints.test.ts` | Pass |
| Duplicate `creature.id` is rejected by `create` and `fromContent` | `duelmon-combat-start.test.ts`, `duelmon-combat-start.content.test.ts` | Pass |
| Supported Moves and the demo still pass | `duelmon-combat-start.content.test.ts`, `combat-start.test.ts`, `turn-history.test.ts`, `history-reconstruction-product.test.ts` | Pass |

## Acceptance criteria

- [x] `Phase1MoveConstraints` rejects Moves outside the Phase 1 content set with `unsupported-move`.
- [x] `DuelmonCombatStart.fromContent` rejects the documented fixed-damage, locked, and self-target Moves without a partial combat.
- [x] `DuelmonTurnDeclarations.receive` and `DuelmonCombatTurn.resolve` reject the same Moves with the same reason and path.
- [x] A synthetic self-target Move is rejected and is not reinterpreted against the opponent.
- [x] `DuelmonCombatStart.create` and `DuelmonCombatStart.fromContent` reject duplicate `creature.id` values.
- [x] The five supported Moves and the demo keep their current values.
- [x] The package suite, full suite, type-check, and lint pass.
- [x] A changeset is included for the changed packages.

## References

- Epic #82 — Esqueleto de una batalla Gen 1.
- #83 — Empezar un combate uno contra uno.
- #105 — Elegir un movimiento.
- #122 — Resolver el orden por velocidad.
- #158 — Cerrar los huecos de validación de contenido y estado de la Fase 1.
- `docs/grill/0003-combat-plugin-roadmap.md` — Q8 and Q13.
- `docs/content/82-phase-1-minimum-content.md`.
- `docs/content/85-initial-battle-state.md`.
- `plugins/duelmon/CONTEXT.md`.
- `plugins/duelmon/README.md`.
