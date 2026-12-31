# Move PP in the history

> Epic: #82 — Esqueleto de una batalla Gen 1
> User story: #191 — Ver y gastar puntos de poder
> Task: #202 — Registrar los puntos restantes o gastados en el historial
> Blocked by: #201

## Scope and privacy

This change adds one readable line to every action entry of the Duelmon combat
history: the remaining and maximum uses of the Move the action resolved. The
line is read from the same successor snapshot the entry already stores, so the
history cannot disagree with the combat state.

It does not block Moves without uses (#192), change the report format (#200), or
restore PP. It also does not add a new persisted payload: the snapshot remains
the source of truth.

## Decisions

- **The line is derived from the recorded snapshot.** `actionPpLine` looks up the
  actor and Move in the entry's successor `Combat` and reads the `movePp` record.
  There is no second copy of the value to drift.
- **The line follows the action outcome.** A hit, a miss, and an immune hit all
  record it, because all three are resolved uses. It appears after the outcome
  line and before the embedded report.
- **The text is player-readable.** `ember-burst has 24/25 uses left.` names the
  Move, states the current uses first and the maximum second, and matches the
  report line. A zero count reads `0/25`, so the remaining value stays explicit.
- **A snapshot without Move PP keeps the old text.** Synthetic histories built
  before the state existed remain readable; the line is omitted rather than
  throwing or inventing a value.

## Fixture and scenarios

The action-entry fixture is a combat after a hit with `ember-burst` at `24/25`.
The tests cover:

1. an action entry records `ember-burst has 24/25 uses left.`;
2. a missed action still records the remaining uses;
3. an immune hit still records the remaining uses;
4. the exact text is pinned against the serialized successor snapshot;
5. a real turn records the remaining uses of both actions from the successor state;
6. a snapshot without `movePp` omits the line;
7. the existing history, report, start, and integration suites stay green.

## Results

Executed on 2026-12-05:

| Command | Result |
| --- | --- |
| `bun test plugins/duelmon/tests/domain/history --conditions=development` | 81 pass, 0 fail, 230 expect() calls |
| `bun run test` | 719 pass, 0 fail, 3475 expect() calls, 68 files |
| `bun run typecheck` | Pass |
| `bun run lint:fix` | Pass |

| Acceptance criterion | Test or evidence | Result |
| --- | --- | --- |
| The history shows the remaining or spent uses | `records the remaining uses of the resolved Move` | pass |
| The value matches the resulting state | The line is read from the entry's successor snapshot; `records the remaining PP of each real action` | pass |
| The entry is readable without implementation knowledge | `ember-burst has 24/25 uses left.` | pass |
| No duplicate entries or invented data | One line per action entry, derived from the recorded snapshot | pass |
| The history does not contradict the report or state | The embedded report renders the same `movePp` records | pass |

## Acceptance criteria

- [x] The history shows the remaining or spent uses.
- [x] The value matches the resulting state.
- [x] The entry is readable without implementation knowledge.
- [x] There are no duplicate entries or invented data.
- [x] The history does not contradict the report or the state.

## References

- Epic #82 — Esqueleto de una batalla Gen 1
- User story #191 — Ver y gastar puntos de poder
- Task #202 — Registrar los puntos restantes o gastados en el historial
- [Move PP consumption](./201-move-pp-consumption.md)
- [Move PP display](./200-move-pp-display.md)
- [Duelmon glossary](../../plugins/duelmon/CONTEXT.md)
