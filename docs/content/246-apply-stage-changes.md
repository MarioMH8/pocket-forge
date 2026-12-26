# Apply stage changes and emit events

> Epic: #82 — Esqueleto de una batalla Gen 1
> User story: #233 — Aplicar cambios de características
> Task: #246 — Aplicar los cambios de etapa al objetivo o al usuario y emitir eventos

## Scope and privacy

This change applies the stat-stage changes a Status Move declares. It adds the
`Gen1StageChange` value object, resolves the receiver from the Move target,
writes the saturated stage into the successor combat, and emits one
`attribute-modified` event per real change.

It does not change how stages affect damage, turn order, or accuracy (#247), and
it does not record the changes in the history (#248). Primary status, secondary
effects, volatile states, objects, and abilities stay outside the story.

## Decisions

- **The Move target picks the receiver.** A `self` Move applies its boosts to
  the attacker; any other supported Move applies them to the declared target.
  The receiver's write path comes from the resolved combatant, so the action
  never guesses a group.
- **Saturation drops the no-op.** `Gen1StageChange.apply` runs every boost
  through the stat-stage rule, each one seeing the stage left by the previous
  one, so two boosts on the same stat (or on `spa` and `spd`, which collapse
  into Special) apply in sequence. A boost that lands on the value already held
  (`+1` at `+6`, `-1` at `-6`) produces no change and therefore no event; a
  boost that crosses the bound stores the bound and reports the applied delta
  (`+2` at `+5` resolves to `+6`, delta `+1`).
- **One event per change, in declaration order.** The `move-used` event stays
  first; each change follows with sequence `2..N`. The payload carries the
  attribute key, the before and after values, `operation: set` (the action
  writes the absolute clamped stage), the `combatant` scope, and the receiver
  id, so a consumer can reconstruct the same state from the events alone.
- **Unknown stat keys are content errors.** The Phase 2 policy now also requires
  every declared stat of a stage-changing Status Move to resolve through
  `Gen1StatStages`, so an unknown key is rejected before a turn can declare the
  Move. The neutral Move view keeps a shape-only predicate; `Gen1StageChange`
  still throws if one slips through, instead of ignoring it.
- **The history does not print zero damage for a Status Move.** The action
  emits `move-used` with damage `0` and effectiveness `1`; the outcome line now
  skips the damage sentence for a non-immune zero-damage action, so a Status
  Move reads as an action instead of a harmless hit. The immunity line is
  unchanged.
- **The state is plain numbers.** The stages are written as combatant
  attributes, so the successor primitives survive a clone and a JSON round trip
  without a new serialization path.

## Fixture and scenarios

The scenarios use the real catalog, the real plugin, and the fixture Moves from
#245:

1. `Gen1StageChange` applies several boosts in order and exposes the key, the
   target, the before/after values and the applied delta;
2. it reports the applied amount when the change saturates and drops a boost
   that does not move the stage;
3. it lowers to the `-6` bound and rejects an unknown stat key;
4. `useMove` applies `swords-dance` to the user and emits `move-used` plus one
   `attribute-modified` event;
5. `useMove` applies `growl` to the opponent and leaves the user untouched;
6. a saturated `swords-dance` emits only `move-used` and keeps `+6`;
7. the successor primitives survive `structuredClone` with the stage intact;
8. `growl` leaves the status, the sleep counter, and the toxic counter alone.

## Results

Executed on 2026-12-07:

| Command | Result |
| --- | --- |
| `bun test plugins/duelmon --conditions=development` | 814 pass, 0 fail, 3921 expect() calls, 75 files |
| `bun run test` | 814 pass, 0 fail, 3921 expect() calls, 75 files |
| `bun run typecheck` | Pass |
| `bun run lint:ci` | Pass |

| Acceptance criterion | Test or evidence | Result |
| --- | --- | --- |
| The change reaches the correct receiver | `applies a self Status Move stage change to the user and emits one event`; `applies a foe Status Move stage change to the target` | pass |
| Stages saturate at -6/+6 | `reports the applied amount when the change saturates`; `drops a boost that saturates into the current stage`; `lowers a stage down to the -6 bound` | pass |
| One event per change | The action event array has `move-used` plus one `attribute-modified` per change; the saturated case has one event | pass |
| No primary status or secondary effect is applied | `does not apply a primary status or a secondary effect with a stage change` | pass |
| The resulting state is serializable | `keeps the successor combat serializable after a stage change` | pass |

## Acceptance criteria

- [x] The change reaches the correct receiver.
- [x] Stages saturate at -6/+6.
- [x] One event per change is emitted.
- [x] No primary status or secondary effect is applied.
- [x] The resulting state is serializable.

## References

- Epic #82 — Esqueleto de una batalla Gen 1
- User story #233 — Aplicar cambios de características
- Task #246 — Aplicar los cambios de etapa al objetivo o al usuario y emitir eventos
- [Stat-stage rule](./244-stat-stage-rules.md)
- [Status stage Moves](./245-status-stage-moves.md)
- [Duelmon glossary](../../plugins/duelmon/CONTEXT.md)
