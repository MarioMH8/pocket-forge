# Showing the complete combat history

> Epic: #82 — Esqueleto de una batalla Gen 1
> Parent story: #146 — Leer un registro básico del combate
> Task: #150 — Mostrar el historial completo en orden y con textos comprensibles
> Blocked by: #147, #148, #149. Unblocks: #151.

## Scope and privacy

This document is internal to the Duelmon plugin. It defines the textual
projection of the complete basic combat history: the start, every resolved
action with its damage and effectiveness, every faint, and the final result, in
strict chronological order and with player-readable text.

The repository has no UI, so this projection is the display. It reads the same
entries that battle resolution records and adds no second log. It does not change
the combat rules, the turn order, the declaration contract, the entry format, or
the recorded snapshots. It adds no UI, persistence, later-phase state, status
conditions, stat stages, or power points.

## Source of truth

`DuelmonCombatHistory.lines()` reads only `entries()` and each entry's `text`.
The entries are already the canonical, ordered record built by `start` and
`recordTurn`; the projection never keeps a manual copy, never recomputes a
result, and never invents an event:

```text
class DuelmonCombatHistory {
  lines(): readonly string[] {
    const lines: string[] = [];

    for (const entry of this.list) {
      if (lines.length > 0) {
        lines.push('');
      }

      lines.push(...entry.text.split('\n'));
    }

    return Object.freeze(lines);
  }

  toString(): string {
    return this.lines().join('\n');
  }
}
```

The returned array is new and frozen on every call, so a caller cannot mutate the
history through it. Repeated calls are deterministic for the same history, and
`toString()` is exactly `lines().join('\n')`.

## Text format

One blank line separates each entry from the next. Every entry reuses the
readable text recorded in #127/#148/#149, so the projection adds no new wording
and no new data:

| Entry | Text |
| --- | --- |
| `start` | `DuelmonCombatReport` of the initial snapshot. |
| `action` | The order line with both Speeds or the fixed tie, the optional damage and effectiveness line, and the report of the successor snapshot. |
| `faint` | `<combatant> fainted.` followed by the report of the faint snapshot. |
| `result` | `Group "<winner>" wins.` or `The combat ended in a draw.` followed by the report of the final snapshot. |

A complete first-action victory renders as:

```text
Combat "combat-1"

Group "player" (active: player-emberling)
  * player-emberling (emberling) [Fire] HP 99/99
      - ember-burst (Fire / Special / 40 power)
      - tackle (Normal / Physical / 35 power)

Group "opponent" (active: opponent-aquafin)
  * opponent-aquafin (aquafin) [Water] HP 1/104
      - aqua-burst (Water / Special / 40 power)
      - tackle (Normal / Physical / 35 power)

player-emberling acted first with ember-burst on opponent-aquafin (Speed 70 > 48)
It dealt 20 damage. It was super effective.

Combat "combat-1"
...

opponent-aquafin fainted.

Combat "combat-1"
...

Group "player" wins.

Combat "combat-1"
...
```

The exact report body is the one `DuelmonCombatReport` already produces for each
snapshot, so the projection never drifts from the recorded state.

## Ordering

Entries keep the strict chronological order they were recorded in:

1. the `start` entry;
2. one `action` entry per resolved action, in the real resolution order;
3. one `faint` entry immediately after the action whose real damage leaves its
   target at zero hit points or below;
4. the final `result` entry, only when the resolution carries an outcome.

A declaration the turn skipped or never reached has no entry. A combat that is
still active has no result. A faint the history already contains is not repeated.
The projection only presents that order; it never reorders or deduplicates it.

## What is shown and what is not

Shown: the initial combat, each actor, Move, and target, the real order, the real
damage and type effectiveness when the action connected, the fainted combatant,
and the winner or draw. Those are the facts the player needs to explain the
outcome from the history alone.

Not shown: PP, accuracy, priority, status conditions, stat stages, seeds, raw
battle stats beyond the order line the existing action text already uses, damage
formulas, effectiveness multipliers, or any other later-phase or internal
implementation detail. The text contains no label such as `effectiveness`,
`multiplier`, `formula`, or `level`.

## Tests

The behaviour is covered by:

- [`plugins/duelmon/tests/domain/history/duelmon-combat-history.test.ts`](../../plugins/duelmon/tests/domain/history/duelmon-combat-history.test.ts)
  for the start-only projection, the complete chronological text, exact blank-line
  separation, the frozen `lines()` array, `toString()` equality, the excluded
  details, determinism, and immutability.
- [`plugins/duelmon/tests/integration/turn-history.test.ts`](../../plugins/duelmon/tests/integration/turn-history.test.ts)
  for the complete battle through the real `DuelmonCombatPlugin`, action
  bindings, composition rule, completion rule, and `Gen1UseMoveMechanics`.

| Acceptance criterion | Test | Result |
| --- | --- | --- |
| The history shows start, actions, damage, effectiveness, faint, and result | `renders the complete history in chronological order`; `shows the complete battle in chronological order through the real plugin` | Pass |
| The entries are in chronological order | `renders the complete history in chronological order`; `shows the complete battle in chronological order through the real plugin` | Pass |
| The texts are readable and use no internal terms | `does not expose information outside Phase 1` | Pass |
| The history matches the final battle state | `renders the complete history in chronological order`; `shows the complete battle in chronological order through the real plugin` | Pass |
| No later-phase status, stat-change, or power-point data is shown | `does not expose information outside Phase 1` | Pass |

## Results

Executed on 2026-12-03:

| Command | Result |
| --- | --- |
| `bun test plugins/duelmon/tests/domain/history plugins/duelmon/tests/integration/turn-history.test.ts --conditions=development` | 86 pass, 0 fail, 290 expect() calls, 3 files |
| `bun run test` | 637 pass, 0 fail, 3127 expect() calls, 62 files |
| `bun run typecheck` | Pass |
| `bun run lint:fix` | Pass |

## Acceptance criteria

- [x] El historial muestra inicio, acciones, daño, eficacia, debilitamiento y resultado.
- [x] Las entradas están en orden cronológico.
- [x] Los textos son legibles y no usan términos internos.
- [x] El historial es coherente con el estado de la batalla.
- [x] No se muestran datos de estados, cambios o puntos de poder de fases posteriores.

## References

- [Epic #82 — Esqueleto de una batalla Gen 1](https://github.com/MarioMH8/pocket-forge/issues/82)
- Parent story #146 — Leer un registro básico del combate.
- Task #150 — Mostrar el historial completo en orden y con textos comprensibles.
- [Basic combat history entry format](./147-history-entry-format.md).
- [Recording damage and effectiveness in the history](./148-history-damage-effectiveness.md).
- [Recording faint and final result in the history](./149-history-faint-result.md).
- [Recording the turn order in the history](./127-order-history.md).
- [Duelmon glossary](../../plugins/duelmon/CONTEXT.md).
