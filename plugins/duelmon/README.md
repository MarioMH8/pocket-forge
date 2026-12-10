<h1 align="center">
  @pocket-forge/duelmon
</h1>

<p align="center">
  Private Duelmon Combat action resolver for Pocket Forge.
</p>

This package is private. It lives outside the neutral Combat core and proves
that Move logic and authored bindings compose through public extension
contracts instead of importing implementation details.

- `DuelmonCombatPlugin` resolves the `modifyAttribute` and `useMove` actions.
- Authored action bindings are validated by `CombatActionBindingSet.create`
  from `@pocket-forge/combat-engine/domain` against the resolver catalog.
- `DuelmonCatalog.fromDataset` bridges the dataset from
  `@pocket-forge/duelmon-dataset` to neutral `Species` and `Move` entities, so
  the plugin never depends on the dataset shape.

## Catalog bridge

`DuelmonCatalog.fromDataset(dataset)` builds the neutral catalog once at
startup and returns `Either<DuelmonCatalogError[], DuelmonCatalog>` instead of
producing a partially valid catalog. It validates the complete 15×15 type
chart, every species and move type, and duplicated identifiers before
constructing any entity. The real extracted dataset builds through this
boundary.

The catalog exposes:

- `findSpecies` / `findMove` by dataset identifier.
- `typeMultipliers(moveType, defenderTypes)`, the per-defender-type multiplier
  list the Gen 1 damage formula needs. It is the single type API; the
  `useMove` event derives its effectiveness from the product of this list.

`DuelmonCombatPlugin(attributeDefinitions, catalog, mechanics)` requires the
project attribute catalog, the Duelmon catalog, and the generation mechanics
from the composition edge. `modifyAttribute` validates and saturates against
the attribute definitions; `useMove` reads moves and species from the Duelmon
catalog. Actions and their descriptors live in the same classes, so the plugin
catalog and resolver map are built from one action list.

## Reading the initial state

`DuelmonCombat`, `DuelmonCombatantGroup`, and `DuelmonCombatant` are read-only
semantic views over the `Combat` snapshot returned by `DuelmonCombatStart`.
`DuelmonCombatReport` renders that same snapshot as readable text for the
minimal screen:

```ts
const combat = DuelmonCombatStart.fromContent(request, catalog, definitions).getRight();
const report = DuelmonCombatReport.fromCombat(combat);

console.log(report.toString());
```

`DuelmonCombatStart.DEFINITIONS` is the default attribute bundle: Gen 1 battle
stats, the group active subset, and the required `movePp` definition. Inject it,
or an equivalent catalog that includes `DuelmonMovePp.DEFINITION`.

The report shows each group's active combatant, current and maximum HP, species
types, loadout moves, and each Move's current and maximum PP. A Move with no uses
left is marked `no uses left` in its line. The report does not render accuracy,
priority, status conditions, stat stages, or other information outside the
current slice. Views keep no manual copy of the state: the `Combat` snapshot
remains the source of truth.

## Declaring a turn action

A turn declaration is the same parsed shape as the plugin input: one actor,
one Move, and one target. `DuelmonCombatInput.parse` validates the runtime
shape and returns `Either<CombatResolutionError[], DuelmonCombatInput>`:

```ts
const declaration = DuelmonCombatInput.parse({
  actorId: 'player-emberling',
  moveId: 'ember-burst',
  target: { id: 'opponent-aquafin', scope: 'combatant' },
}).getRight();
```

Phase 1 declarations target a combatant; the shared input also carries the
target scopes used by the other registered actions. A declaration without a
`moveId` is rejected instead of selecting a default Move, and one declaration
carries exactly one Move. The declaration is input, not state: parsing it does
not change the `Combat`, and `Combat` has no pending or confirmed action state.
Actor activity, Move ownership, remaining Move PP, and target validity are not
checked by the parser; they belong to declaration validation against the combat
before the turn resolves. `DuelmonTurnDeclaration.validate` owns those rules and
the plugin applies them to `useMove` declarations before dispatch. A Move with
no uses left is rejected with `Move "<id>" has no uses left` and changes nothing;
no other Move is selected in its place. Phase 2 move
support is a different boundary: `DuelmonTurnDeclarations.receive` applies
`Phase2MoveConstraints`, while the parser, the declaration, and the plugin stay
generic. Phase 2 move declarations bind every content Move to `useMove`; generic
actions such as `modifyAttribute` stay outside the turn-declaration contract.

## Receiving the turn declarations

`DuelmonTurnDeclarations.receive(catalog, combat, declarations)` validates the
two declarations of a turn together:

```ts
const declarations = DuelmonTurnDeclarations.receive(catalog, combat, [
  { actorId: 'player-emberling', moveId: 'ember-burst', target: { id: 'opponent-aquafin', scope: 'combatant' } },
  { actorId: 'opponent-aquafin', moveId: 'aqua-burst', target: { id: 'player-emberling', scope: 'combatant' } },
]);
```

It parses each entry with `DuelmonCombatInput.parse` and validates it with
`DuelmonTurnDeclaration.validate`, which applies the Move Availability rule, then
applies the Phase 2 move-support policy (`Phase2MoveConstraints`) at the turn
boundary, and finally requires exactly one declaration per group in a strict
one-versus-one combat. Missing, duplicated, spent, unsupported, or out-of-scope
declarations are rejected with aggregated failures; nothing is resolved, no events are emitted, and the `Combat` stays
unchanged. The policy is a turn-content rule, not a generic action rule:
`DuelmonTurnDeclaration.validate` and the plugin keep applying their own
contracts; for callers that do not go through a turn, the engine still
resolves bound actions and `useMove` keeps reporting its own category, accuracy,
or effect failures. The set exposes its declarations in combat order and looks
them up by group or actor. Speed ordering and resolution belong to the turn
service (#125). See
[Turn declarations](../../docs/content/124-turn-declarations.md).

## Ordering declared actions

`DuelmonTurnOrder` defines the Phase 2 order of the combatants that declare an
action. It reads the priority of the declared Move and `speed` from the battle
state, then sorts the validated declarations through the semantic views:

```ts
const order = DuelmonTurnOrder.fromDeclarations(combat, declarations);
const [first, second] = order.ordered();
```

The higher Move priority goes first. Equal priority compares battle Speed, higher
first, and an exact priority and Speed tie is decided by the combat
`RandomPocket`. Only the tie consumes randomness, and the advanced state is kept
in the resolved combat. Priority always comes from the validated declaration,
never from a loose number. Stat stages and paralysis are not applied. See
[Phase 2 turn order](../../docs/content/177-phase-2-order.md).

## Resolving the turn

`DuelmonCombatTurn` receives the two declarations, orders them by priority and
Speed, and resolves each declared action through the Combat Engine:

```ts
const turn = new DuelmonCombatTurn(catalog, engine);
const result = turn.resolve(combat, [
  { actorId: 'player-emberling', moveId: 'quick-jab', target: { id: 'opponent-aquafin', scope: 'combatant' } },
  { actorId: 'opponent-aquafin', moveId: 'aqua-burst', target: { id: 'player-emberling', scope: 'combatant' } },
]);
const { actions, resolution } = result.getRight();
```

The ordered combatant acts first and the other one acts afterwards when it is
still standing (`hp > 0`). Each action runs against the successor `Combat` of
the previous one, so the battle state is updated after every action. The service
returns a `DuelmonCombatTurnResult`: one `CombatResolution` with the final
combat, the events of every action merged in turn order and renumbered from one,
and the engine outcome when an action completes the combat; plus `actions`, the
resolved actor, Move, target, priority, Speed, tie-break flag, and successor
snapshot of each action, in the order they actually ran. `priority` and `speed`
are read from the state used to order the turn, and `tieBreak` is `true` when the
combat random state decided an exact priority and Speed tie. Only the declared
Move of each side is resolved.

The turn stops at the action that completes the battle. The service keeps the
engine outcome and `winnerGroupId`, returns the completed successor, and never
resolves the remaining declaration, so it emits no event and consumes no PP or
randomness for it. A turn over a combat that is already `completed` is rejected
with `CombatEngineError('combat-not-active')` before the declarations are
validated. See
[Stopping the turn after the combat completes](../../docs/content/126-stop-after-completion.md).

An invalid declaration or a failed action returns `Either.left` without a
partial resolution, and the caller keeps the original `Combat` and
`RandomPocket`. The order applies priority and the random tie; stat stages and
paralysis are not applied. See
[Phase 2 turn order](../../docs/content/177-phase-2-order.md).

## Recording the start

`DuelmonCombatHistory` records the combat in the basic history as ordered,
serializable entries. The start entry keeps the canonical `Combat` snapshot and
the readable report text, both built from the same `Combat` the resolution
uses:

```ts
const combat = DuelmonCombatStart.fromContent(request, catalog, definitions).getRight();
const history = DuelmonCombatHistory.start(combat);
const entry = history.entries()[0];

console.log(entry?.text);
```

## Recording the turn order

`DuelmonCombatHistory.recordTurn(result)` appends one `action` entry per action
the turn actually resolved, in the real resolution order. Each entry keeps the
actor, Move, target, zero-based turn order, declared Move priority, Speed, and
random tie-break flag, the successor `Combat` snapshot of the action, and
readable text that reuses `DuelmonCombatReport` for that snapshot. The first line
explains the position with the priority, both Speeds, and the random tie:

```text
player-emberling acted first with ember-burst on opponent-aquafin (Priority 0, Speed 70 > 48)
opponent-aquafin acted second with aqua-burst on player-emberling (Priority 0, Speed 48 < 70)
player-emberling acted first with ember-burst on opponent-aquafin (Priority 0, Speed 70 = 70, random tie-break)
```

When the action dealt damage, one outcome line follows the order line and
precedes the report. It explains the real damage and type effectiveness without
naming internal formulas or multipliers:

```text
player-emberling acted first with ember-burst on opponent-aquafin (Priority 0, Speed 70 > 48)
It dealt 15 damage. It was not very effective.

Combat "combat-1"
...
```

```ts
const recorded = DuelmonCombatHistory.start(combat).recordTurn(result.getRight());
const [, firstAction, secondAction] = recorded.entries();
```

A declaration that the turn skipped, or never reached because an earlier action
completed the battle, has no action in the turn result and therefore no history
entry. Recording always returns a new history; the receiver is never mutated.
See [Recording the turn order in the history](../../docs/content/127-order-history.md).

Each entry exposes `kind` (`start`, `action`, `faint`, or `result`), the
serialized `combat` primitives, and the readable `text`. An action entry also
exposes its action identity and optional damage and effectiveness. The history
hydrates back through `DuelmonCombatHistory.fromPrimitives`, keeps its entries in
record order, and never keeps a manual copy of the battle state.

## Recording a miss

When the resolved action missed its accuracy check, the history records one
action entry with `missed: true`, read from the real `move-missed` event. The
entry keeps no damage and no effectiveness, and its text explains the failure:

```text
player-emberling acted first with ember-spark on opponent-aquafin (Priority 0, Speed 100 > 48)
It missed.

Combat "combat-1"
...
```

A miss never records a faint, an immunity line, or a damage line. The other
action of the turn keeps its own entry. See
[Phase 2 accuracy history](../../docs/content/196-accuracy-history.md).

## Recording faint and final result

`recordTurn` also appends the real faint and final result events in strict
chronological order. Immediately after an action whose real damage leaves its
target at zero hit points or below, the history records one `faint` entry with
the affected combatant:

```text
opponent-aquafin fainted.

Combat "combat-1"
...
```

The faint is detected from the real successor snapshot of the action and the
real damage of its `move-used` event, never from a manually supplied flag. A
miss, an immune hit with zero damage, or an action that leaves the target above
zero records no faint. A faint the history already contains is never recorded
twice.

When the resolution carries an outcome, the history appends one final `result`
entry after every action and faint. A victory keeps its winning group and a draw
keeps only its status:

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

A combat that is still active has no outcome, so it records no result and no
winner is inferred. The result entry keeps the final combat snapshot, so the
history never contradicts the final state. A first action that ends the battle
therefore records `[start, action, faint, result]`; a continuing knockout
without a completion rule records `[start, action, faint]`; and a draw records
`[start, action, result]`. See
[Recording faint and final result in the history](../../docs/content/149-history-faint-result.md).

The end-to-end product scenarios for different Speed, equal Speed, a knockout in
the first action, invalid declarations, and the recorded order live in
[Turn order product tests](../../docs/content/128-turn-order-product-tests.md).

## Showing the complete history

`DuelmonCombatHistory.lines()` projects the recorded entries into a readable
chronological text: the start, every resolved action with its damage and
effectiveness or its miss, every faint, and the final result. It reads the
entries and their text only, so it never keeps or builds a separate manual log.
One blank line separates each entry from the next, and the returned array is
frozen:

```ts
const history = DuelmonCombatHistory.start(combat).recordTurn(result.getRight());
const lines = history.lines();

console.log(history.toString());
```

```text
Combat "combat-1"
...

player-emberling acted first with ember-burst on opponent-aquafin (Priority 0, Speed 70 > 48)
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

`toString()` joins `lines()` with newlines. Repeated calls are deterministic; the
history stays immutable and the actor, Move, target, damage, effectiveness, faint,
winner, and remaining Move uses are all read from the recorded resolution, never
recomputed. The text uses only the recorded resolution and names no accuracy,
status condition, stat stage, seed, raw battle stat, formula, or internal detail.
See [Showing the complete combat history](../../docs/content/150-history-display.md).

The end-to-end product scenarios for a complete battle played through the real
plugin, action bindings, composition and knockout rules, and `Gen1UseMoveMechanics`
live in
[History reconstruction product tests](../../docs/content/151-history-reconstruction-product-tests.md).

## Extended history entries

The basic history entry format also defines `faint` and `result` entries and
adds optional `damage` and `effectiveness` to an action entry:

```ts
type DuelmonCombatHistoryEntryKind = 'action' | 'faint' | 'result' | 'start';

interface DuelmonCombatHistoryFaintPrimitives {
  readonly combatantId: string;
}

type DuelmonCombatHistoryResultPrimitives =
  { readonly status: 'draw' } | { readonly status: 'victory'; readonly winnerGroupId: string };
```

An action entry carries `damage` and `effectiveness` together, read from the real
`move-used` event of the resolution, only when the action dealt damage; a miss
leaves both absent and sets `missed: true` from the real `move-missed` event.
Action primitives written without either pair stay valid, and a missed action
cannot carry damage or effectiveness. The recording never recomputes damage or
effectiveness from the combat snapshots. A
faint entry carries the fainted combatant identifier, and a result entry carries
either the draw status or the winning group.

`DuelmonCombatHistoryEntry.faint(combat, faint)` and
`DuelmonCombatHistoryEntry.result(combat, result)` build the new entries and
expose detached copies through the `faint` and `result` getters. Their text is
player-readable English followed by the same `DuelmonCombatReport` of the
recorded snapshot:

```text
opponent-aquafin fainted.

Combat "combat-1"
...

Group "player" wins.

Combat "combat-1"
...
```

```text
The combat ended in a draw.

Combat "combat-1"
...
```

The payload fields are present exactly when their `kind` matches, and hydration
rejects a mismatch with `InvalidArgumentError`. Recording a turn appends the real
faint and result entries through these factories after its action entries. See
[Basic combat history entry format](../../docs/content/147-history-entry-format.md),
[Recording damage and effectiveness in the history](../../docs/content/148-history-damage-effectiveness.md),
and
[Recording faint and final result in the history](../../docs/content/149-history-faint-result.md).

## Use Move action

`useMove` resolves a single-target damaging move for one combatant against
another:

1. Resolve the target, combatants, move, species, types, and multipliers.
2. Stop early on immunity, before any accuracy draw, with a `move-used` event
   carrying `damage: 0` and `effectiveness: 0`; the used Move still spends one PP.
3. Delegate stats, accuracy, the Gen 1 random factor, and damage to the
   injected `UseMoveMechanics`.
4. Apply the hit or miss result and update the target HP through the injected
   numeric `hp` attribute definition.
5. Spend one use of the resolved Move on the attacker, including a miss.
   Declaration validation rejects a Move with no uses left before the action
   runs, so the spend never needs to block on its own.

Status moves are rejected by category. Physical and Special moves are accepted
even when their power is 0 by the generic action; a Phase 2 combat only starts
and resolves the seven moves in the Phase 2 content set, with a single opponent
target.

Phase 2 move support is an explicit allowlist: Tackle, Ember Burst, Ember Spark,
Aqua Burst, Leaf Lash, Shade, and Quick Jab. A Move outside that set is rejected
with `unsupported-move` at the start and at the turn boundary, so fixed damage,
locked turns, unique effects, multi-target selectors, and uncaptured behavior
are never simulated as an ordinary single-target hit. Quick Jab is the
positive-priority Move in the set; the other six use priority `0`. Ember Spark
has accuracy 90 and can miss; the rest always hit.

## Generation seam

`UseMoveAction` owns orchestration: target resolution, immunity ordering,
events, and the target HP update. `UseMoveResolution` owns move, species,
combatant, type, multiplier, and power/accuracy resolution.
`UseMoveMechanics.resolve` is the generation seam; `Gen1UseMoveMechanics`
reads `Gen1BattleStats`, owns the accuracy check and the 217–255 roll, and
delegates the formula to `Gen1Damage`. A future generation adds a mechanics
implementation without touching the action, and the generic seam never
assumes a single Special stat.

## Gen 1 damage slice

`Gen1Damage.calculate` follows the original integer truncation order:

```
base = floor(floor(floor(2 * level / 5 + 2) * power * attack / defense) / 50) + 2
```

- Immunity (any type multiplier equal to 0) returns 0 damage.
- STAB applies `floor(base * 1.5)` for a matching attacker type.
- Each defender-type multiplier applies with a `floor` after it, in order.
- The random factor applies `floor(damage * randomFactor / 255)`, with
  `randomFactor` drawn from 217–255.
- A non-immune hit deals at least 1 damage.

The per-type truncation matters: Ice against Water/Flying starts from a base of
37 and resolves to 36, not 37.

## Current limitations

This slice covers a single damaging hit per action. It does not implement:

- Restoring spent Move PP and the no-available-Move resource fallback.
- Switching.
- Status conditions, volatile statuses, or stat stages.
- Critical hits and their ratio.
- Secondary effects, drain, recoil, or multi-hit moves.
- Only the seven Phase 2 content moves are accepted. Moves outside that set,
  including fixed-damage, OHKO, locked-turn, unique-effect, multi-target, and
  unsupported-target Moves, are rejected with `unsupported-move` at the start
  and at the turn boundary; they are never approximated with the normal formula.
- Accuracy modifiers and switching.

## Dataset

The dataset is generated by `@pocket-forge/duelmon-dataset`. It is not committed
or distributed. See that package's README for the pinned Showdown commit, the
extraction workflow, the dataset shape, and the licensing notes.

The plugin only consumes the generated dataset through `DuelmonCatalog.fromDataset`.

## Roadmap

The next slices — typed record attributes, Gen 1 status and stat-stage coverage, and the remaining turn completion and history slices — are recorded in [docs/grill/0003-combat-plugin-roadmap.md](../../docs/grill/0003-combat-plugin-roadmap.md).
