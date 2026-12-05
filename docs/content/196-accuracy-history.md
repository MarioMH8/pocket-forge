# Phase 2 accuracy history

> Epic: #82 — Esqueleto de una batalla Gen 1
> User story: #190 — Permitir que los movimientos fallen
> Task: #196 — Registrar el fallo en el historial

## Scope and privacy

This change adds the miss payload and the readable miss line to the Duelmon
combat history. It touches the resolved turn action, the action primitives, the
history recording, the entry invariants, the plugin glossary, and the plugin
README.

It does not change the accuracy draw, the damage formula, PP, status effects,
stat stages, or switching.

## Decisions

- **`missed` is read from the real `move-missed` event.** `DuelmonCombatTurn`
  looks for that event in the action's events and sets `missed: true` on the
  resolved action. The history copies the flag into the action entry; it never
  infers a miss from missing damage or from a state comparison.
- **A miss is additive and explicit.** The action primitives gain an optional
  `missed` field, so entries written before this change still hydrate. A missed
  action carries neither `damage` nor `effectiveness`; the entry invariant
  rejects the combination.
- **The text says the Move missed.** `DuelmonCombatHistoryEntry` renders
  `It missed.` after the action line and before the combat report. It never
  renders a damage line, an immunity line, or an effectiveness line for a miss.
- **The flag is `true` or absent.** The review follow-up narrows `missed` to
  `true` so the contract matches the history glossary, documents the miss
  invariant in `assertInvariants`, and reuses the shared accuracy scenario
  builder.

## Fixture and scenarios

The fixture resolves a real turn with the real plugin, bindings, rules, and
`Gen1UseMoveMechanics`. The missable content Move is `ember-spark` with seed
`4`, which fails the first accuracy draw; the opponent's always-hitting Move
still resolves.

The scenarios are:

1. a recorded miss entry carries `missed: true` and no damage or effectiveness;
2. its text contains `It missed.` and contains neither a damage line nor an
   immunity line;
3. the other action still records its own entry;
4. no faint entry is invented;
5. the miss entry snapshot matches the real successor combat;
6. the history round-trips through primitives;
7. a missed action with damage or effectiveness is rejected during hydration.

## Results

Executed on 2026-12-05:

| Command | Result |
| --- | --- |
| `bun test plugins/duelmon/tests/domain/history plugins/duelmon/tests/integration/accuracy-history.test.ts plugins/duelmon/tests/domain/turn/duelmon-combat-turn.test.ts --conditions=development` | 102 pass, 0 fail, 341 expect() calls |
| `bun run test` | 681 pass, 0 fail, 3350 expect() calls, 66 files |
| `bun run typecheck` | Pass |
| `bun run lint:fix` | Pass |

| Acceptance criterion | Test or evidence | Result |
| --- | --- | --- |
| The history includes a miss entry | `records the real miss once and explains it without damage or effectiveness` | pass |
| The entry shows no damage or effectiveness | Same test and `explains a missed action without damage or effectiveness` | pass |
| The text explains that the Move missed | Same tests check `It missed.` | pass |
| The history matches the real result | `matches the real successor combat and round-trips through primitives` | pass |
| There are no duplicate actions or invented data | Action count, missing faint, and the successor-HP checks | pass |

## Acceptance criteria

- [x] The history includes a miss entry.
- [x] The entry shows no damage or effectiveness.
- [x] The text explains that the Move missed.
- [x] The history matches the real result.
- [x] There are no duplicate entries or invented data.

## References

- Epic #82 — Esqueleto de una batalla Gen 1
- User story #190 — Permitir que los movimientos fallen
- Task #196 — Registrar el fallo en el historial
- [Phase 2 accuracy and miss flow](./193-accuracy-miss-flow.md)
- [Phase 2 accuracy resolution](./195-accuracy-resolution.md)
- [Duelmon glossary](../../plugins/duelmon/CONTEXT.md)
