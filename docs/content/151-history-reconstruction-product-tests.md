# History reconstruction product tests

> Epic: #82 — Esqueleto de una batalla Gen 1
> Parent story: #146 — Leer un registro básico del combate
> Task: #151 — Probar la reconstrucción de una batalla completa y la coherencia con el estado
> Blocked by: #147, #148, #149, #150. Unblocks: Fase 5.

## Scope and privacy

This document is internal to the Duelmon plugin. It records the product test
matrix for reconstructing the basic combat history: a complete battle, the real
resolution order, damage and effectiveness, faint and winner, coherence with the
final state, and deterministic replay.

The tests add no production behaviour. They consume the contracts delivered by
#147–#150 through the real product flow: content, combat start, turn resolution,
and history. They do not cover UI, persistence, switching, items, fleeing, PP,
accuracy, priority, status conditions, stat stages, or the Phase 2 and Phase 5
slices.

The complete battle is recorded with the same `DuelmonCombatHistory.start` and
`recordTurn` the product uses. The reconstruction assertions read only the
recorded entries and their snapshots; the real resolved actions are used only as
an independent oracle for order and final state, never to build a second,
hand-written history.

## Product flow

Every scenario goes through the same production path. The engine, plugin,
actions, bindings, and rules are real; the suite contains no engine, plugin, or
resolver double.

| Stage | Production contract |
| --- | --- |
| Content | `DuelmonCombatStartMother.request()` and the fixture catalog from `@pocket-forge/duelmon-dataset` |
| Start | `DuelmonCombatStart.fromContent` |
| Engine | `CombatEngine` composed with `DuelmonCombatMother.plugin()` (`DuelmonCombatPlugin` + `Gen1UseMoveMechanics`), `useMoveBindings`, `OneVersusOneCombatRule`, and the real `ThresholdCombatCompletionRule` for knockout and draw cases |
| Turn | `DuelmonCombatTurn.resolve` with one declaration per group, repeated in a bounded loop until completion |
| History | `DuelmonCombatHistory.start` and `recordTurn`, turn by turn |

## Fixture

The complete battle starts from the same fixed starting point as the start,
display, and history tasks.

| Field | Value |
| --- | --- |
| Combat id | `combat-1` |
| Groups | `player`, `opponent` |
| Active combatants | `player-emberling`, `opponent-aquafin` |
| Player creature | `emberling`, Fire, HP 99/99, Speed 70, moves `ember-burst`, `tackle` |
| Opponent creature | `aquafin`, Water, HP 104/104, Speed 48, moves `aqua-burst`, `tackle` |
| Random state | `{ seed: 42, state: 42 }` |
| Knockout rule | `hp <= 0`, opposing group wins |

The complete battle declares `ember-burst` on `opponent-aquafin` and
`aqua-burst` on `player-emberling` every turn. Seed 42 and the real Gen 1
damage slice make the resolution deterministic:

| Turn | First action | State after it | Second action | State after it |
| --- | --- | --- | --- | --- |
| 1 | `player-emberling` with `ember-burst`: 15 damage, effectiveness 0.5 | player 99/99, opponent 89/104 | `opponent-aquafin` with `aqua-burst`: 42 damage, effectiveness 2 | player 57/99, opponent 89/104 |
| 2 | `player-emberling` with `ember-burst`: 14 damage, effectiveness 0.5 | player 57/99, opponent 75/104 | `opponent-aquafin` with `aqua-burst`: 41 damage, effectiveness 2 | player 16/99, opponent 75/104 |
| 3 | `player-emberling` with `ember-burst`: 14 damage, effectiveness 0.5 | player 16/99, opponent 61/104 | `opponent-aquafin` with `aqua-burst`: 44 damage, effectiveness 2 | player 0/99, opponent 61/104 |

The third turn completes the combat in the opponent's favour. The recorded
history is `start`, six action entries, `faint` for `player-emberling`, and the
`result` victory for group `opponent`. The loop is bounded to 10 turns and fails
explicitly if the completion rule does not end the battle.

## Product scenarios

The product tests live in
[`plugins/duelmon/tests/integration/history-reconstruction-product.test.ts`](../../plugins/duelmon/tests/integration/history-reconstruction-product.test.ts).

### A complete battle is reconstructable from the history alone

The start entry is the initial `Combat.toPrimitives()` snapshot and its text is
the same `DuelmonCombatReport`. Every action entry is compared, in order, with
the actions the real turns resolved: actor, Move, target, Speed, tie-break flag,
damage, effectiveness, and successor snapshot. This proves both the identity and
the resolution order of each action.

For every action entry, the target HP is read from the previous entry snapshot
and from the action entry snapshot. The test asserts that the successor HP is
exactly the previous HP reduced by the recorded damage, clamped at zero, and that
the action snapshot is the successor the real action produced. The damage and
effectiveness pair is present and positive for every action of this battle.

The faint entry is the only one, immediately follows the action whose target is
`player-emberling`, names that combatant, and carries a snapshot where that
combatant has 0 HP. The final result entry follows the faint, names the winning
group `opponent`, and carries the final combat snapshot. The final snapshot
equals both the last recorded entry and the real resolution's final `Combat`, so
the history cannot contradict the displayed state.

The readable assertion checks that `toString()` contains the start, the first and
second action lines with their real damage and effectiveness, the last
super-effective hit, the faint, and the victory, in that order. It also checks
the excluded Phase 1 details and that `lines()` is exactly `toString()` split by
newline, separated by one blank line per entry.

### Deterministic replay

The same start and decisions are resolved twice. Both runs produce the same
history primitives, the same readable text, and the same final `Combat`. This
proves the reconstruction never depends on hidden state or a different random
path.

### First-action completion

The opponent starts at 15 HP with the real knockout rule. `ember-burst` deals
15 and leaves it at 0, so only the first action runs. The history is exactly
`[start, action, faint, result]`; the faint names `opponent-aquafin`, the result
names group `player`, and the final entry snapshot equals the final combat.

### Draw

Both creatures start at 40 HP with the real threshold completion rule
(`hp <= 50`, `threshold-group`). The first action leaves both sides inside the
threshold, so the engine returns a draw and stops the turn. The history is
`[start, action, result]`, with no faint and no invented winner; the result
payload is only `{ status: 'draw' }`.

### Active battle without a result

The same fixed start resolves one turn without a completion rule. The history is
`[start, action, action]`, the combat stays `active`, and no result entry or
winner is inferred. The last entry snapshot still equals the real resolution
combat.

### Immune zero-damage action

The opponent is the Ghost `wisp` and both sides use `tackle`. Normal damage
against Ghost is immune, so the player's action records `damage: 0` and
`effectiveness: 0`, renders `It had no effect.`, leaves the target at 110/110, and
appends no faint. The opponent's Normal `tackle` against the Fire player still
deals its real damage. This is the reachable zero-damage case in Phase 1.

## Snapshot reconstruction reasoning

Every entry keeps the canonical `Combat.toPrimitives()` snapshot of the moment it
records, and its text is `DuelmonCombatReport` over that same snapshot. A reader
can therefore reconstruct the battle without hidden state:

1. The start entry is the initial state.
2. Consecutive action entries expose the real action order and each successor
   state. Comparing the target HP in adjacent snapshots explains the recorded
   damage; the action payload names the acting combatant, Move, target, Speed,
   tie-break, damage, and effectiveness.
3. A faint entry follows the action that left its target at zero HP and names the
   affected combatant. Its snapshot is the same successor state.
4. The result entry is last and carries the final snapshot together with the
   winning group or the draw status.
5. The last snapshot equals the final `Combat` the resolution returned, so the
   history and the displayed state agree.

Damage may exceed the target's remaining HP, so the successor reduction is the
remaining HP (clamped at zero), not the raw damage number. The test uses that
real product rule.

## Results

Executed on 2026-12-03:

| Command | Result |
| --- | --- |
| `bun test plugins/duelmon/tests/integration/history-reconstruction-product.test.ts --conditions=development` | 7 pass, 0 fail, 115 expect() calls, 1 file |
| `bun test plugins/duelmon --conditions=development` | 397 pass, 0 fail, 1622 expect() calls, 35 files |
| `bun run test` | 644 pass, 0 fail, 3242 expect() calls, 63 files |
| `bun run typecheck` | Pass |
| `bun run lint:fix` | Pass, no findings |

| Acceptance criterion | Test | Result |
| --- | --- | --- |
| A complete battle can be reconstructed from the history | `reconstructs a complete battle from the history alone` | Pass |
| The history shows damage and effectiveness | `reconstructs a complete battle from the history alone`; `shows the complete battle in readable chronological order` | Pass |
| The history shows the faint and the winner | `reconstructs a complete battle from the history alone`; `records exactly the first action when it completes the battle`; `records a draw result without inventing a winner or a faint` | Pass |
| The history matches the final state | `reconstructs a complete battle from the history alone`; `records no result while the battle is still active` | Pass |
| A person can explain the result using only the history | `shows the complete battle in readable chronological order` | Pass |
| Results documented | This document | Pass |

## Findings and limitations

- No production gap was found in #147–#150; the suite is green against the
  current contracts and no production file changed.
- Phase 1 content only admits always-hit damaging Moves, so a real miss is not
  reachable through `DuelmonTurnDeclarations.receive`. The reachable
  zero-damage case is immunity, which by the #147/#149 contract keeps
  `damage: 0` and `effectiveness: 0`, renders `It had no effect.`, and records no
  faint. The miss case (no damage/effectiveness pair and no outcome line) stays
  covered at the history-entry and turn levels by #148/#149.
- The complete battle ends with the opponent winning because `aqua-burst` is
  super effective and deals more damage per turn than `ember-burst`. The test
  pins the real values on purpose; a future damage-formula change updates them.
- The draw case uses the real `ThresholdCombatCompletionRule`, not a hand-built
  outcome. The draw is produced because both groups cross the threshold on the
  same action.
- `speed` is shown only inside the existing order line (`Speed 70 > 48`). No
  accuracy, priority, PP, status, stat-stage, seed, formula, multiplier, raw
  battle stat, or level detail enters the text.

## Acceptance criteria

- [x] Una batalla completa se puede reconstruir leyendo el historial.
- [x] El historial muestra daño y eficacia.
- [x] El historial muestra el debilitamiento y el ganador.
- [x] El historial coincide con el estado final.
- [x] Una persona puede explicar el resultado usando solo el historial.
- [x] Resultados documentados.

## References

- [Epic #82 — Esqueleto de una batalla Gen 1](https://github.com/MarioMH8/pocket-forge/issues/82)
- Parent story #146 — Leer un registro básico del combate.
- Task #147 — [Basic combat history entry format](./147-history-entry-format.md).
- Task #148 — [Recording damage and effectiveness in the history](./148-history-damage-effectiveness.md).
- Task #149 — [Recording faint and final result in the history](./149-history-faint-result.md).
- Task #150 — [Showing the complete combat history](./150-history-display.md).
- [Turn order product tests](./128-turn-order-product-tests.md).
- [Duelmon glossary](../../plugins/duelmon/CONTEXT.md).
