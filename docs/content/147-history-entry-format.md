# Basic combat history entry format

> Epic: #82 — Esqueleto de una batalla Gen 1
> Parent story: #146 — Leer un registro básico del combate
> Task: #147 — Definir el formato de entrada del historial básico y su extensión para daño y eficacia
> Blocked by: None. Unblocks: #148, #149.

## Scope and privacy

This document is internal to the Duelmon plugin. It defines the extended format
of a basic combat history entry: the entry kinds, the action damage and
effectiveness payload, the faint payload, and the final result payload, together
with their factories and invariants.

It does not record damage or effectiveness from turns (#148) and it does not
change `DuelmonCombatHistory.recordTurn` to append faint or result entries
(#149). It only defines the format and the values that later slices will build
from the real resolution. It adds no UI, persistence, or combat rule.

## Entry kinds

```ts
type DuelmonCombatHistoryEntryKind = 'action' | 'faint' | 'result' | 'start';
```

| Kind | Meaning |
| --- | --- |
| `start` | The initial combat state. |
| `action` | One action the turn actually resolved. |
| `faint` | A combatant that fainted. |
| `result` | The final outcome: a victory or a draw. |

A start entry and an action entry keep the shape defined by
[the start history](./88-start-history.md) and
[the order history](./127-order-history.md). The new kinds reuse the same
canonical `Combat` snapshot and readable report.

## Entry primitives

```ts
interface DuelmonCombatHistoryActionPrimitives {
  readonly actorId: string;
  readonly damage?: number;
  readonly effectiveness?: number;
  readonly moveId: string;
  readonly speed: number;
  readonly targetId: string;
  readonly tieBreak: boolean;
}

interface DuelmonCombatHistoryFaintPrimitives {
  readonly combatantId: string;
}

type DuelmonCombatHistoryResultPrimitives =
  { readonly status: 'draw' } | { readonly status: 'victory'; readonly winnerGroupId: string };

interface DuelmonCombatHistoryEntryPrimitives {
  readonly action?: DuelmonCombatHistoryActionPrimitives;
  readonly combat: CombatPrimitives;
  readonly faint?: DuelmonCombatHistoryFaintPrimitives;
  readonly kind: DuelmonCombatHistoryEntryKind;
  readonly result?: DuelmonCombatHistoryResultPrimitives;
  readonly text: string;
}
```

| Field | Meaning |
| --- | --- |
| `action` | Actor, Move, target, actor Speed, tie-break flag, and the optional damage and effectiveness; present exactly when `kind` is `action`. |
| `combat` | Canonical `Combat.toPrimitives()` snapshot of the recorded moment. |
| `faint` | The combatant that fainted; present exactly when `kind` is `faint`. |
| `kind` | Event the entry records. |
| `result` | Final outcome and, for a victory, the winning group; present exactly when `kind` is `result`. |
| `text` | Readable text for the same snapshot. |

`damage` and `effectiveness` are present together only when the action dealt
damage. A miss leaves both absent, so an action that did not connect never
invents a damage value or a multiplier. Action primitives written before this
extension, without either field, stay valid.

## Invariants

1. **One payload per kind.** `action` is present if and only if `kind` is
   `action`; `faint` is present if and only if `kind` is `faint`; `result` is
   present if and only if `kind` is `result`.
2. **Start has no payload.** A start entry keeps `action`, `faint`, and `result`
   absent, so primitives written by #88 still hydrate unchanged.
3. **Damage and effectiveness travel together.** When either field is present on
   an action, both are present. A miss leaves both absent.
4. **Hydration is closed.** `fromPrimitives` rejects any primitives that violate
   the rules above with `InvalidArgumentError` instead of producing an entry that
   contradicts its own kind.
5. **Detached copies.** Entry snapshots and payloads are cloned on construction,
   on hydration, and on every getter and `toPrimitives()` call, so a caller
   cannot mutate the recorded entry through a returned object.

## Factories

`DuelmonCombatHistoryEntry` keeps the existing `start(combat)` and
`action(combat, action)` factories and adds:

```ts
DuelmonCombatHistoryEntry.faint(combat, { combatantId: 'opponent-aquafin' });
DuelmonCombatHistoryEntry.result(combat, { status: 'draw' });
DuelmonCombatHistoryEntry.result(combat, { status: 'victory', winnerGroupId: 'player' });
```

The class exposes the new payloads through the `faint` and `result` getters. Each
getter returns a detached copy, or `undefined` for another entry kind.
`toPrimitives()` includes the payload field only for its kind, and
`fromPrimitives()` round-trips and preserves the detached copies.

## Readable text

The new entries reuse `DuelmonCombatReport` for the recorded snapshot, preceded
by one player-readable English line. The text contains no internal formula such
as damage calculation terms or effectiveness multipliers.

### Faint

```text
opponent-aquafin fainted.

Combat "combat-1"

Group "player" (active: player-emberling)
  * player-emberling (emberling) [Fire] HP 99/99
      - ember-burst (Fire / Special / 40 power)
      - tackle (Normal / Physical / 35 power)

Group "opponent" (active: opponent-aquafin)
  * opponent-aquafin (aquafin) [Water] HP 0/104
      - aqua-burst (Water / Special / 40 power)
      - tackle (Normal / Physical / 35 power)
```

### Victory

```text
Group "player" wins.

Combat "combat-1"
...
```

### Draw

```text
The combat ended in a draw.

Combat "combat-1"
...
```

## Compatibility

- Existing `start` primitives without `action`, `faint`, or `result` hydrate and
  serialize unchanged.
- Existing action primitives without `damage` or `effectiveness` remain valid and
  round-trip as before.
- Hydrating an action entry now also requires the damage/effectiveness pair to be
  complete when either field is present.
- Recording a turn appends its action entries followed by the real faint and
  result entries. See
  [Recording faint and final result in the history](./149-history-faint-result.md).

## Tests

The behaviour is covered by:

- [`plugins/duelmon/tests/domain/history/duelmon-combat-history-entry.test.ts`](../../plugins/duelmon/tests/domain/history/duelmon-combat-history-entry.test.ts)
  for the start/action compatibility, damage/effectiveness payload, faint and
  result payloads, readable text, invariant rejection, detached copies, and
  round-trip.
- [`plugins/duelmon/tests/domain/history/duelmon-combat-history.test.ts`](../../plugins/duelmon/tests/domain/history/duelmon-combat-history.test.ts)
  for hydrating faint and result entries in order and round-tripping action
  primitives with damage and effectiveness.

| Acceptance criterion | Test | Result |
| --- | --- | --- |
| The existing start and action entries stay compatible | `records a start entry`; `records an action entry with its actor, Move, and target`; `round-trips through primitives`; `round-trips action primitives` | Pass |
| The action format defines damage and effectiveness | `records an action entry with damage and effectiveness`; `round-trips action primitives with damage and effectiveness` | Pass |
| The format defines how a faint is recorded | `records a faint entry with its combatant`; `renders the faint text followed by the report`; `round-trips faint primitives` | Pass |
| The format defines how the winner or final result is recorded | `records a victory result entry with its winner`; `records a draw result entry`; `renders the victory text followed by the report`; `renders the draw text followed by the report`; `round-trips victory result primitives`; `round-trips draw result primitives` | Pass |
| The history stays serializable and readable | `hydrates faint and result entries in record order`; `does not expose internal formulas in the faint or result text`; `does not share its faint payload or snapshot with the caller`; `does not share its result payload or snapshot with the caller` | Pass |
| No later-phase state, changes, or power points are added | `does not expose information outside Phase 1`; `rejects an action with damage but no effectiveness`; `rejects an action with effectiveness but no damage` | Pass |

## Results

Executed on 2026-12-03:

| Command | Result |
| --- | --- |
| `bun test plugins/duelmon/tests/domain/history --conditions=development` | 56 pass, 0 fail, 120 expect() calls, 2 files |
| `bun run test` | 613 pass, 0 fail, 2992 expect() calls, 62 files |
| `bun run typecheck` | Pass |
| `bun run lint:fix` | Pass |

## Acceptance criteria

- [x] Las entradas de inicio y acción existentes siguen siendo compatibles.
- [x] El formato de una acción define daño y eficacia.
- [x] El formato define cómo se registra el debilitamiento.
- [x] El formato define cómo se registra el ganador o resultado final.
- [x] El historial sigue siendo serializable y legible.
- [x] No se añaden estados, cambios ni puntos de poder de fases posteriores.

## References

- [Epic #82 — Esqueleto de una batalla Gen 1](https://github.com/MarioMH8/pocket-forge/issues/82)
- Parent story #146 — Leer un registro básico del combate.
- Task #147 — Definir el formato de entrada del historial básico y su extensión para daño y eficacia.
- [Start history](./88-start-history.md).
- [Recording the turn order in the history](./127-order-history.md).
- [Duelmon glossary](../../plugins/duelmon/CONTEXT.md).
