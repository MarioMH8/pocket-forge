# Gen 1 battle state in the report and history

> Epic: #82 — Esqueleto de una batalla Gen 1
> User story: #232 — Ver el estado completo de la batalla
> Task: #242 — Mostrar etapas, estado y contadores en el reporte y el historial
> Blocked by: #241

## Scope and privacy

This change renders the Phase 3 battle state in `DuelmonCombatReport`: every
active combatant now shows its primary status, sleep and toxic counters, and the
six stat stages with signed values. Every history entry embeds the same report,
so the start, action, faint, and result entries show the state without a second
implementation.

It does not test the product scenarios (#243). It does not show volatile
statuses, secondary-effect details, or any later-phase data.

## Decisions

- **One report renders the state for the screen and the history.** The history
  entry already embeds `DuelmonCombatReport.toString()`, so adding the lines
  once covers both surfaces and they cannot disagree.
- **The report reads the view, not the raw attribute map.** It uses the semantic
  getters and `statStages()` from #241, so stage saturation and the status
  fallback stay in one place.
- **Stages are signed.** A positive stage renders as `+2`, zero as `0`, and a
  negative stage as `-2`, which matches the -6..+6 domain and avoids reading a
  buff as a large flat number.
- **The lines are player-readable.** The report uses `Status`, `sleep turns`,
  `toxic counter`, and the stat names; it never prints the internal attribute
  keys such as `attackStage`, `sleepTurns`, or `toxicCounter`.
- **The counters are always present.** Even with `none`, the report shows zero
  sleep turns and a zero toxic counter, so the reader can see that the state was
  read instead of omitted.

## Fixture and scenarios

The fixture is the started `emberling` combat for the initial view and a
combatant with `sleep`, three sleep turns, four toxic counters, and a `+2`
attack stage for the non-zero view. The tests cover:

1. the exact report lines for both started combatants, including status and
   stages;
2. non-zero stages, status, and counters with their readable formatting;
3. the absence of internal attribute keys, base-stat values, priority, and the
   seed;
4. the start history entry rendering the same text as the report;
5. the action entry report inheriting the state lines;
6. the complete history reconstruction product scenario, whose exclusion list
   now targets internal keys instead of the visible state.

## Results

Executed on 2026-12-07:

| Command | Result |
| --- | --- |
| `bun run test` | 776 pass, 0 fail, 3728 expect() calls, 72 files |
| `bun run typecheck` | Pass |
| `bun run lint:fix` | Pass |

| Acceptance criterion | Test or evidence | Result |
| --- | --- | --- |
| The report shows status, stages, and counters | `renders the initial HP, active combatant, types, state, moves, and PP`; `renders non-zero stages, status, and counters` | pass |
| The history uses the same report | `renders the same readable text as the combat report`; `keeps the readable text consistent with its serialized snapshot` | pass |
| The texts are readable | `does not render internal details`; the action and history exclusion lists reject internal keys | pass |
| No volatile status or later-phase data is shown | No volatile field is read; the report only reads the six stages, status, and counters | pass |
| The view and the report match the state | The report reads the semantic view from the same snapshot; the serialized snapshot test re-renders the entry text | pass |

## Acceptance criteria

- [x] The report shows status, stages, and counters.
- [x] The history uses the same report.
- [x] The texts are readable.
- [x] No volatile status or later-phase data is shown.
- [x] The view and the report match the state.

## References

- Epic #82 — Esqueleto de una batalla Gen 1
- User story #232 — Ver el estado completo de la batalla
- Task #241 — Exponer etapas y estado en la vista semántica de la criatura
- Task #242 — Mostrar etapas, estado y contadores en el reporte y el historial
- [Combat plugin roadmap](../grill/0003-combat-plugin-roadmap.md) — Q9 and Q10
- [Duelmon glossary](../../plugins/duelmon/CONTEXT.md)
