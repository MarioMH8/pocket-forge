# Move PP contract docs

> Epic: #82 — Esqueleto de una batalla Gen 1
> User story: #191 — Ver y gastar puntos de poder
> Task: #224 — Actualizar la documentación del contrato de puntos de poder
> Blocked by: None

## Scope and privacy

This change updates the Duelmon package README and agent guide for the Move PP
slice: the report renders PP, `useMove` spends it, the history records the
remaining uses, `DuelmonCombatStart.DEFINITIONS` is the default attribute bundle,
and blocking a zero-use Move remains the next story.

It also fixes the stale Phase 1 labels in the combat-start product test and the
numbering of the Move PP history record. No production behaviour changes.

## Decisions

- **The README names the default bundle.** A host that previously injected only
  `Gen1BattleStats.DEFINITIONS` now loses every start because `movePp` is
  required. The README points at `DuelmonCombatStart.DEFINITIONS` instead of
  leaving the composition edge implicit.
- **The limitations own the missing block.** The slice clamps at zero and still
  resolves the Move; the README says that blocking belongs to the next story
  instead of claiming PP is not tracked.
- **The history text is described as recorded state.** The README now says the
  actor, Move, target, damage, effectiveness, faint, winner and remaining uses
  all come from the recorded resolution.

## Fixture and scenarios

No new runtime behaviour. The checks are the existing suites plus the docs lint.

## Results

Executed on 2026-12-05:

| Command | Result |
| --- | --- |
| `bun run test` | 728 pass, 0 fail, 3511 expect() calls, 69 files |
| `bun run typecheck` | Pass |
| `bun run lint:fix` | Pass |

| Acceptance criterion | Evidence | Result |
| --- | --- | --- |
| README describes the PP report, spend, history and bundle | `plugins/duelmon/README.md` | pass |
| Limitations no longer list PP tracking | `Current limitations` | pass |
| AGENTS guide has no stale Phase 1 labels | `plugins/duelmon/AGENTS.md` | pass |
| Move PP records are consistent | `docs/content/202-move-pp-history.md`, `docs/content/203-move-pp-product-tests.md` | pass |
| No production behaviour changes | Diff only touches docs and one test label | pass |

## Acceptance criteria

- [x] The README describes the PP report line, the PP spend, the history line, and the default definitions bundle.
- [x] The current limitations no longer list PP tracking as missing.
- [x] The package AGENTS guide describes the report and start contract without stale Phase 1 labels.
- [x] The Move PP content records have consistent numbering and command tables.
- [x] No production behaviour changes.

## References

- Epic #82 — Esqueleto de una batalla Gen 1
- User story #191 — Ver y gastar puntos de poder
- Task #224 — Actualizar la documentación del contrato de puntos de poder
- [Move PP product tests](./203-move-pp-product-tests.md)
- [Duelmon glossary](../../plugins/duelmon/CONTEXT.md)
