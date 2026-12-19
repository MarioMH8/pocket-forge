# Recording faint and final result in the history

> Epic: #82 — Esqueleto de una batalla Gen 1
> Parent story: #146 — Leer un registro básico del combate
> Task: #149 — Registrar debilitamiento y ganador
> Blocked by: #147, #148. Unblocks: #150, #151.

## Scope and privacy

This document is internal to the Duelmon plugin. It records how
`DuelmonCombatHistory.recordTurn` appends the real faint and final result of a
resolved turn to the basic combat history, preserving the existing action order
and the final-state coherence.

It does not change the combat rules, the turn order, the declaration contract,
the action entry format, or the readable action text of #127/#148. It adds no
UI, persistence, later-phase state, stat changes, or power points.

## Source of truth

The history reads only the real turn result. `turn.actions` is still the
canonical action order, each action carries the successor `Combat` snapshot of
its resolution, and `turn.resolution.outcome` is the outcome the engine reached:

```text
class DuelmonCombatHistory {
  recordTurn(turn: DuelmonCombatTurnResult): DuelmonCombatHistory {
    const recorded: DuelmonCombatHistoryEntry[] = [];
    const fainted = new Set(this.list.flatMap(entry => (entry.faint ? [entry.faint.combatantId] : [])));

    for (const action of turn.actions) {
      recorded.push(DuelmonCombatHistoryEntry.action(action.combat, actionPrimitives));

      if (!DuelmonCombatHistory.faints(action, fainted)) {
        continue;
      }

      recorded.push(DuelmonCombatHistoryEntry.faint(action.combat, { combatantId: action.targetId }));
      fainted.add(action.targetId);
    }

    const { outcome } = turn.resolution;

    if (outcome) {
      recorded.push(DuelmonCombatHistoryEntry.result(turn.resolution.combat, DuelmonCombatHistory.resultOf(outcome)));
    }

    return new DuelmonCombatHistory([...this.list, ...recorded]);
  }
}
```

The receiver is never mutated: every recording returns a new history with the
previous entries followed by the new ones.

## Detection rule

A faint is recorded immediately after an action only when all of these hold:

1. The action has real damage: `action.damage` is present and greater than zero.
2. The affected combatant in the real successor snapshot `action.combat` is
   fainted, read through `DuelmonCombat`/`DuelmonCombatant` and its `isFainted`
   getter.
3. The history does not already contain a faint for that combatant.

```text
class DuelmonCombatHistory {
  private static faints(action: DuelmonCombatTurnAction, fainted: ReadonlySet<string>): boolean {
    if (action.damage === undefined || action.damage <= 0 || fainted.has(action.targetId)) {
      return false;
    }

    return DuelmonCombat.fromCombat(action.combat)
      .groups()
      .flatMap(group => group.combatants())
      .some(combatant => combatant.id === action.targetId && combatant.isFainted);
  }
}
```

The flag therefore comes from the real resolution, never from a manually
supplied marker. A missed action has no damage, an immune hit carries
`damage: 0` and `effectiveness: 0`, and an action that leaves the target above
zero hit points records no faint. A damage-less or zero-damage action cannot
create a faint even when the snapshot it carries already has zero HP.

## Entry order

Entries keep strict chronological order:

1. one `action` entry per resolved action, in the real resolution order;
2. one `faint` entry immediately after the action whose real damage leaves its
   target at zero HP or below;
3. one `result` entry at the end, only when `turn.resolution.outcome` is present.

| Scenario | Recorded kinds |
| --- | --- |
| The first action completes the battle | `[start, action, faint, result]` |
| A draw outcome | `[start, action, result]` (or the real action count) |
| An action knocks the target out without a completion rule | `[start, action, faint]` |
| The combat keeps going after a non-fainting action | `[start, action]` (or the real action count) |

A declaration the turn skipped or never reached has no action in the result, so
it cannot produce an entry. The history never invents an action, a faint, or a
result that the resolution did not produce.

## Result mapping

`DuelmonCombatHistory.resultOf` uses the public `CombatOutcome` contract:

```text
class DuelmonCombatHistory {
  private static resultOf(outcome: CombatOutcome): DuelmonCombatHistoryResultPrimitives {
    return outcome.isVictory() ? { status: 'victory', winnerGroupId: outcome.winnerGroupId } : { status: 'draw' };
  }
}
```

- A victory carries `winnerGroupId`.
- A draw carries only `status: 'draw'`, with no invented winner.
- A combat that is still active has no outcome, so no result entry and no
  guessed winner or draw is recorded.

## Readable text

Both new entries reuse `DuelmonCombatReport` over the same snapshot they persist.
The faint entry starts with the affected combatant:

```text
opponent-aquafin fainted.

Combat "combat-1"
...
```

A victory names the winning group; a draw names only the outcome:

```text
Group "player" wins.

Combat "combat-1"
...
```

```text
The combat ended in a draw.

Combat "combat-1"
...
```

The text is player-readable English and contains no internal formula, damage
calculation term, or effectiveness multiplier.

## Invariants

1. **Real order.** Action and faint entries follow the resolution order, and the
   result entry is always last.
2. **No invented events.** A miss, an immune hit, or a non-fainting action adds
   no faint; a continuing combat adds no result.
3. **One faint per combatant.** An existing faint in the history is never
   repeated, including when the same combatant faints again in a later turn.
4. **Outcome and winner preserved.** The result entry keeps the engine outcome;
   a draw never receives a winner.
5. **Snapshot and text agree.** Every entry text reuses `DuelmonCombatReport`
   over its own serialized snapshot, so a reader and a consumer see the same
   state.
6. **Immutability and hydration.** Recording returns a new history, and
   `toPrimitives()`/`fromPrimitives()` round-trip every entry kind in order.

## Tests

The behaviour is covered by:

- [`plugins/duelmon/tests/domain/history/duelmon-combat-history.test.ts`](../../plugins/duelmon/tests/domain/history/duelmon-combat-history.test.ts)
  for the real faint after the completing action, the draw result without a
  winner, a faint without a result, misses/immune/non-fainting actions,
  duplicate prevention, and complete-history round-tripping.
- [`plugins/duelmon/tests/integration/turn-history.test.ts`](../../plugins/duelmon/tests/integration/turn-history.test.ts)
  with the real `DuelmonCombatPlugin`, action bindings, composition rule,
  completion rules, and `Gen1UseMoveMechanics`.
- [`plugins/duelmon/tests/integration/turn-order-product.test.ts`](../../plugins/duelmon/tests/integration/turn-order-product.test.ts)
  for the product scenarios whose expected history kinds now include the real
  faint and result entries.

| Acceptance criterion | Test | Result |
| --- | --- | --- |
| Fainting is detected when HP reaches zero | `appends a faint immediately after the action that knocks its target out`; `records exactly the completing action when the first action ends the battle` | Pass |
| The history records the faint with the affected creature | `appends a faint immediately after the action that knocks its target out`; `records a faint without a result while the combat continues` | Pass |
| The history records the final result and winner | `appends a faint immediately after the action that knocks its target out`; `stops after the faster player knocks the opponent out in the first action` | Pass |
| The entry order is correct | `appends a faint immediately after the action that knocks its target out`; `appends a draw result without inventing a winner`; `records a faint without a result while the combat continues` | Pass |
| No result is recorded while the combat continues | `records a faint without a result while the combat continues`; `adds no faint for a miss, an immune hit, or an action that leaves the target standing` | Pass |
| The history does not contradict the final state | `round-trips a complete history and keeps its final snapshot coherent`; `records exactly the completing action when the first action ends the battle` | Pass |
| No duplicate faints | `does not duplicate a faint the history already contains` | Pass |

## Results

Executed on 2026-12-03:

| Command | Result |
| --- | --- |
| `bun test plugins/duelmon --conditions=development` | 383 pass, 0 fail, 1471 expect() calls, 34 files |
| `bun run test` | 630 pass, 0 fail, 3091 expect() calls, 62 files |
| `bun run typecheck` | Pass |
| `bun run lint:fix` | Pass |

## Acceptance criteria

- [x] Se detecta el debilitamiento cuando la vida llega a cero.
- [x] El historial registra el debilitamiento con la criatura afectada.
- [x] El historial registra el resultado final y el ganador.
- [x] El orden de las entradas es correcto.
- [x] No se registra un resultado si el combate continúa.
- [x] El historial no contradice el estado final.

## References

- [Epic #82 — Esqueleto de una batalla Gen 1](https://github.com/MarioMH8/pocket-forge/issues/82)
- Parent story #146 — Leer un registro básico del combate.
- Task #149 — Registrar debilitamiento y ganador.
- [Basic combat history entry format](./147-history-entry-format.md).
- [Recording damage and effectiveness in the history](./148-history-damage-effectiveness.md).
- [Recording the turn order in the history](./127-order-history.md).
- [Stopping the turn after the combat completes](./126-stop-after-completion.md).
- [Duelmon glossary](../../plugins/duelmon/CONTEXT.md).
