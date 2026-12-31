# Record stage changes in the history

> Epic: #82 — Esqueleto de una batalla Gen 1
> User story: #233 — Aplicar cambios de características
> Task: #248 — Registrar los cambios de etapa en el historial

## Scope and privacy

This change carries the applied stat-stage changes from the action events into
the resolved turn action and then into the history action entry, and renders one
readable line per change. It touches the turn action, the turn service, the
history entry, the history container, and the stage rule.

It does not change how the stages are applied or how they affect damage, order,
and accuracy. It does not record primary status, secondary effects, or volatile
states, which stay outside the story.

## Decisions

- **The history reads the real events.** `DuelmonCombatTurn` extracts one
  change per `attribute-modified` event whose attribute is a stage and whose
  payload carries a numeric `before`, a numeric `after`, and a receiver id. It
  never recalcs the change from the Move, so the entry and the successor state
  cannot disagree.
- **A saturated boost is not a change.** Because #246 emits an event only when
  the value moves, a boost already at the bound produces no event and therefore
  no history line.
- **The action carries an empty list, the entry omits it.** The resolved action
  always exposes `stageChanges`, frozen, so a consumer can read it without an
  optional check; the history primitive only includes `stages` when the list is
  non-empty, which keeps the primitives of a damaging action unchanged.
- **The line names the stat, the direction, the amount, and both stages.** The
  attribute key is mapped back to the stat through the stage rule, and the line
  reads for example `opponent-aquafin's attack fell by 1 (stage 0 → -1).`
- **The invariants are strict.** A recorded stage change needs a real stage
  attribute key, a non-empty target, two different safe integers, and no repeat
  of the same combatant and attribute inside one action, so a malformed history
  fails at construction instead of rendering a lie.
- **The turn-order class doc is corrected here.** #247 changed the order to use
  the effective Speed, and the class doc still said "raw battle Speed". The
  correction ships with this leaf instead of rewriting the reviewed commit.

## Fixture and scenarios

The scenarios use the real catalog, the real turn service, and the real plugin:

1. resolving a real `growl` turn records `attackStage` `0 → -1` for the
   opponent, renders the `attack fell by 1 (stage 0 → -1)` line, and leaves the
   successor state at `-1`;
2. a history entry with two changes renders one `fell` and one `rose` line with
   their values;
3. a repeated change for the same combatant and attribute is rejected;
4. a change that names a non-stage attribute is rejected;
5. `Gen1StatStages.statOfAttributeKey` maps the six keys back to their stats and
   rejects any other key.

## Results

Executed on 2026-12-07:

| Command | Result |
| --- | --- |
| `bun test plugins/duelmon --conditions=development` | 580 pass, 0 fail |
| `bun run test` | 827 pass, 0 fail, 3947 expect() calls, 75 files |
| `bun run typecheck` | Pass |
| `bun run lint:ci` | Pass |

| Acceptance criterion | Test or evidence | Result |
| --- | --- | --- |
| The history shows the stat and its values | `records the stage change of a Status Move with its before and after values`; `renders one line per stage change with its direction and values` | pass |
| The record matches the state | The turn test asserts the recorded `attackStage` and the successor combatant at `-1` | pass |
| The text is readable | `attack fell by 1 (stage 0 → -1)` | pass |
| There are no duplicates | `rejects a repeated stage change for the same combatant and attribute` | pass |
| No status or secondary effect is recorded | The stage list only accepts stage attribute keys; the status payload is unchanged | pass |

## Acceptance criteria

- [x] The history shows the stat and its values.
- [x] The record matches the state.
- [x] The text is readable.
- [x] There are no duplicates.
- [x] No status or secondary effect is recorded.

## References

- Epic #82 — Esqueleto de una batalla Gen 1
- User story #233 — Aplicar cambios de características
- Task #248 — Registrar los cambios de etapa en el historial
- [Apply stage changes](./246-apply-stage-changes.md)
- [Stage effects](./247-stage-effects.md)
- [Duelmon glossary](../../plugins/duelmon/CONTEXT.md)
