# Phase 2 accuracy content

> Epic: #82 — Esqueleto de una batalla Gen 1
> User story: #190 — Permitir que los movimientos fallen
> Task: #194 — Añadir al contenido de prueba un movimiento con precisión inferior a 100

## Scope and privacy

This change adds the Phase 2 accuracy fixture to the Duelmon content set. It
touches the start policy, the content tests, the plugin glossary, and the
plugin README.

It does not change the turn-resolution contract or the history contract. The
miss event and the random-state threading already exist in
`Gen1UseMoveMechanics` and `UseMoveAction`; later leaves verify and document
them.

## Decisions

- **Ember Spark is the missable content Move.** The dataset fixture already
  contains it with accuracy `90`, category `Special`, power `40`, type `Fire`,
  and no status, stat-stage, secondary, drain, recoil, multi-hit, or
  high-critical-ratio effect. It is compatible with the Phase 1 battle state.
- **Ember Burst is the always-hitting comparison.** Its dataset accuracy is
  `true`, so the catalog maps it to accuracy `100` and `alwaysHits: true`.
- **The accuracy rejection leaves the policy.** A selected damaging Move may
  now have accuracy below `100`. The explicit allowlist remains the safety gate,
  so an uncaptured Move that can miss is still rejected by its content-set
  reason, not by its accuracy.

The accuracy and miss rule itself is recorded in
[Phase 2 accuracy and miss flow](./193-accuracy-miss-flow.md).

## Fixture and scenarios

The fixture is the existing `DuelmonDatasetMother`, which already declares
`ember-spark` at accuracy `90`. The new tests read it through the real catalog
and start a combat through `DuelmonCombatStart.fromContent`.

The scenarios are:

1. the missable Move exists, is damaging, has accuracy below `100`, and carries
   no status, stat-stage, or secondary effect;
2. an always-hitting Move exists with accuracy `100` and `alwaysHits: true`;
3. both Moves pass the Phase 2 support policy;
4. a combat starts with both Moves in one loadout.

## Results

Executed on 2026-12-05:

| Command | Result |
| --- | --- |
| `bun test plugins/duelmon/tests/domain/start --conditions=development` | 59 pass, 0 fail, 198 expect() calls |
| `bun run test` | 668 pass, 0 fail, 3280 expect() calls, 64 files |
| `bun run typecheck` | Pass |
| `bun run lint:fix` | Pass |

| Acceptance criterion | Test or evidence | Result |
| --- | --- | --- |
| The content includes a Move with accuracy below 100 | `includes a compatible move that can miss and an always-hitting move` | pass |
| The Move is Phase 1-compatible with no status, changes, or secondary effects | Same test; `Phase2MoveConstraints.unsupportedReason` and the semantic predicates | pass |
| The content also includes an always-hitting Move | Same test checks `ember-burst` | pass |
| The selection is documented | This record and `plugins/duelmon/README.md` | pass |

## Acceptance criteria

- [x] The content includes a Move with accuracy below 100.
- [x] The Move is Phase 1-compatible and has no status, changes, or secondary
  effects.
- [x] The content includes an always-hitting Move.
- [x] The selection is documented.

## References

- Epic #82 — Esqueleto de una batalla Gen 1
- User story #190 — Permitir que los movimientos fallen
- Task #194 — Añadir al contenido de prueba un movimiento con precisión
  inferior a 100
- [Phase 2 accuracy and miss flow](./193-accuracy-miss-flow.md)
- [Duelmon glossary](../../plugins/duelmon/CONTEXT.md)
