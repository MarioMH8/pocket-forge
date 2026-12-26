# Status moves that only change stages

> Epic: #82 — Esqueleto de una batalla Gen 1
> User story: #233 — Aplicar cambios de características
> Task: #245 — Permitir que useMove resuelva movimientos de estado que solo cambian etapas

## Scope and privacy

This change lets `useMove` resolve a Status Move whose only effect is a
stat-stage change. It relaxes the Phase 2 move-support policy, teaches the
declaration contract that a self-targeting Move targets its user, and splits the
Gen 1 mechanics and the action so a Status Move consumes PP and draws accuracy
without damage.

It does not apply the stage change or emit a stage event; that is #246. It also
leaves primary status, secondary effects, volatile states, and objects outside
the story.

## Decisions

- **One predicate names the supported shape.** `DuelmonMove.changesOnlyStages`
  is `true` for a Status Move that declares boosts and carries no primary
  status, volatile status, secondary effect, drain, recoil, or multi-hit. The
  policy and the action read the predicate instead of repeating six checks.
- **The policy keeps its old message for every other Status Move.** A Status
  Move without a supported stat-stage shape is still rejected with the existing
  `is a Status move, which is outside Phase 2` text, so the boundary reason the
  earlier stories pinned does not change. The supported shape adds a self or a
  single-opponent target, the unsupported-flag check, and the content set.
- **A self-targeting Move declares its user as target.** The declaration
  contract resolves the target's active combatant as before, then requires the
  actor itself when the Move targets `self`, and the only opposing group
  otherwise. The phase-one target rules otherwise stay the same.
- **The content set grows by the story's fixture Moves.** The dataset fixture
  gains `swords-dance` (user attack +2), `agility` (user speed +2),
  `sand-attack` (foe accuracy -1), `screech` (foe defense -2, 85 accuracy), and
  `double-team` (user evasion +1). `growl` was already the follow-up fixture
  added by story #232. Every one of them is an explicit content id, not a
  shape-only allowance.
- **The mechanics owns the accuracy draw for both categories.** A Status Move
  runs the accuracy check and returns zero damage without consuming the damage
  random factor. The alternative, a second mechanics method, would duplicate
  the accuracy flow the issue asks to reuse.
- **A Status Move aimed at the user ignores the type chart.** A self Status Move
  resolves with a neutral multiplier, so a Normal self Move never becomes immune
  against a Ghost user. A Status Move aimed at the opponent keeps the type chart
  and can fail on an immune target, which is the Gen 1 behavior; the immunity
  branch consumes PP, emits `move-used` with effectiveness `0`, and applies no
  stage change or randomness.
- **Nothing is applied yet.** The action emits `move-used` with damage `0` and
  effectiveness `1`, consumes one PP, and advances only the accuracy draw. The
  successor combat keeps the stages it had, which is what #246 changes.

## Fixture and scenarios

The fixture is the shared `DuelmonDatasetMother`, read through the real catalog
and the real `DuelmonCombatPlugin`. The scenarios are:

1. the policy supports the six Status moves and a synthetic Status Move with a
   boost;
2. the policy rejects a Status Move that also applies a status or a secondary
   effect;
3. the declaration rejects a self-targeting Move declared against the opponent
   and accepts it against the actor;
4. the action resolves a self Status Move without damage, spending one PP and
   leaving the random state untouched because the Move always hits;
5. the action resolves a foe Status Move without damage and spends one PP;
6. a missable Status Move advances the random state once when it hits and does
   not consume the damage factor;
7. a missable Status Move emits `move-missed`, keeps HP, and spends one PP.

## Results

Executed on 2026-12-07:

| Command | Result |
| --- | --- |
| `bun test plugins/duelmon --conditions=development` | 557 pass, 0 fail |
| `bun run test` | 804 pass, 0 fail, 3893 expect() calls, 74 files |
| `bun run typecheck` | Pass |
| `bun run lint` | Pass |

| Acceptance criterion | Test or evidence | Result |
| --- | --- | --- |
| A Status Move with boosts resolves without damage | `resolves a Status Move that only changes stages without damage`; `resolves a Status Move against the opponent without damage` | pass |
| Accuracy and a miss are respected | `draws only accuracy for a missable Status Move that hits`; `emits a miss for a missable Status Move without damage` | pass |
| One PP is consumed | Both resolution tests assert the remaining uses | pass |
| No primary status or secondary effect is applied | The action has no status branch; the policy rejects a Status Move that carries one | pass |
| The Move is not rejected for being a Status Move | The policy and the action accept `changesOnlyStages` | pass |

## Acceptance criteria

- [x] A Status Move with boosts resolves without damage.
- [x] Accuracy and a miss are respected.
- [x] One PP is consumed.
- [x] No primary status or secondary effect is applied.
- [x] The Move is not rejected for being a Status Move.

## References

- Epic #82 — Esqueleto de una batalla Gen 1
- User story #233 — Aplicar cambios de características
- Task #245 — Permitir que useMove resuelva movimientos de estado que solo cambian etapas
- [Stat-stage rule](./244-stat-stage-rules.md)
- [Duelmon glossary](../../plugins/duelmon/CONTEXT.md)
