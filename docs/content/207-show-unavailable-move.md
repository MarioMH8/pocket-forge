# Show a Move without uses

> Epic: #82 — Esqueleto de una batalla Gen 1
> User story: #192 — Bloquear movimientos sin usos
> Task: #207 — Mostrar el motivo en la vista o el registro
> Blocked by: #205

## Scope and privacy

This change renders the Move Availability rule in the Duelmon Combat Report: a
Move whose `movePp` record is at zero keeps its line and gains the shared
`, no uses left` marker. The history builds every entry from the same report, so
the start entry and the embedded report of an action entry explain the blocked
Move too.

It also removes the stale "clamps at zero without blocking it" note from the
`consumeMovePp` JSDoc, the README action steps, and the previous Move PP test
changeset, because #206 makes that statement false.

It does not reject a declaration (#206) or run the product matrix (#208). It
does not restore PP, add items, berries, a resource Move, or a default Move, and
it does not change the report format for available Moves.

## Decisions

- **The report reads the shared rule.** The marker comes from
  `DuelmonMoveAvailability`, so the list, the declaration, and the report cannot
  disagree about a Move.
- **The unavailable Move keeps its line.** Hiding it would lose the explanation;
  the line keeps the type, category, power, and PP, then appends the reason.
- **Available Moves keep the previous format.** The marker only appears at zero,
  so existing readers of `, PP <current>/<max>` and the previous report tests
  stay valid.
- **The history inherits the marker.** Entries already reuse the report text, so
  the readable record and the snapshot agree without a second formatter.
- **The marker is player language.** `no uses left` names the reason without
  internal identifiers or formulas; the rejection message reuses the same phrase.
- **The stale limitation goes with the marker.** The `consumeMovePp` JSDoc, the
  README action step, and the previous product-test changeset still described
  the zero-use Move as allowed. Keeping them would contradict the report and the
  rejection, so the same change corrects them.

## Fixture and scenarios

The fixture is the default start with `player-emberling`'s `ember-burst` at
`0/25`; `tackle` stays at `35/35`. The tests cover:

1. the zero-use Move line carries `, no uses left`;
2. the other Move keeps its PP line without the marker;
3. a Move below the maximum still renders `24/25` without the marker;
4. a combat without Move PP keeps the previous line;
5. a history start entry carries the same marker in its report;
6. an action-entry report inherits the same marker from the snapshot.

## Results

Executed on 2026-12-06:

| Command | Result |
| --- | --- |
| `bun test plugins/duelmon/tests/domain/report/duelmon-combat-report.test.ts plugins/duelmon/tests/domain/history/duelmon-combat-history-entry.test.ts --conditions=development` | 66 pass, 0 fail, 166 expect() calls |
| `bun run test` | 750 pass, 0 fail, 3549 expect() calls, 70 files |
| `bun run typecheck` | Pass |
| `bun run lint:fix` | Pass |

| Acceptance criterion | Test or evidence | Result |
| --- | --- | --- |
| The view or the record shows the reason | `marks a Move with no uses left as unavailable`; `marks a Move with no uses left in the entry report` | pass |
| The text is understandable for the player | The line reads `PP 0/25, no uses left` | pass |
| The information matches the state | The marker is read from the same `movePp` record the line renders | pass |
| No information outside Phase 2 is shown | The report still excludes accuracy, priority, status, and stats | pass |
| No alternative Move is suggested | The line names only the spent Move; the other Moves keep their own lines | pass |

## Acceptance criteria

- [x] The view or the record shows the reason.
- [x] The text is understandable for the player.
- [x] The information matches the state.
- [x] No information outside Phase 2 is shown.
- [x] No alternative Move is suggested by default.

## References

- Epic #82 — Esqueleto de una batalla Gen 1
- User story #192 — Bloquear movimientos sin usos
- Task #207 — Mostrar el motivo en la vista o el registro
- [Exclude Moves without uses](./205-exclude-unavailable-moves.md)
- [Duelmon glossary](../../plugins/duelmon/CONTEXT.md)
