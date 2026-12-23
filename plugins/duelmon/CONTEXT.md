# Duelmon

Duelmon combat plugin and its catalog bridge. Terms here are specific to
`@pocket-forge/duelmon`; core Combat vocabulary stays in
`packages/combat/CONTEXT.md`, and dataset vocabulary stays in
`plugins/duelmon-dataset/CONTEXT.md`.

## Language

**Duelmon Combat Plugin**:
The private product name of the Duelmon action resolver. It implements the Combat Action Resolver contract, registers the Modify Attribute Action and the generalized Use Move Action, and has no plugin id or `supports` check; the app wires it with an action binding set.
_Avoid_: Core action resolver, engine plugin, Combat Action Plugin

**Duelmon Catalog**:
The neutral bridge built by `DuelmonCatalog.fromDataset` from the Duelmon Dataset. It exposes Species and Move entities plus `typeMultipliers`, validates the complete Gen 1 type chart and the Gen 1 move-effect vocabulary at the boundary, and is required by the Duelmon Combat Plugin.
_Avoid_: Dataset loader, content registry

**Duelmon Move View**:
A read-only semantic projection of a neutral Move. It exposes typed getters and predicates such as `isStatus`, `changesOnlyStages`, `hasSecondaryEffect`, and `drains`, and hides the attribute map; the neutral Move remains the source of truth.
_Avoid_: Move wrapper, move DTO

**Duelmon Species View**:
A read-only semantic projection of a neutral Species. It exposes its types and base stats in the shape the Gen 1 stat formula consumes.
_Avoid_: Species wrapper, species DTO

**Duelmon Combatant View**:
A read-only semantic projection of a neutral Combatant. It exposes level, HP, battle stats, the six stat stages, the primary status and its counters, the embedded Species, the loadout Moves, which of them are available, and their Move PP; the full loadout keeps unavailable Moves, while the available list filters them without picking a default. It reads the combat snapshot, reads a missing state as its initial value, saturates a stage or counter outside its range when hydrating a raw snapshot, and rejects an unknown status. Battle-state writes still go through primitives.
_Avoid_: Combatant wrapper, battle DTO

**Duelmon Combat View**:
A read-only semantic projection of a neutral Combat. It exposes the combat groups in order and their active subset, and never replaces the Combat as the source of truth.
_Avoid_: Battle DTO, combat wrapper

**Duelmon Combatant Group View**:
A read-only semantic projection of a neutral Combatant Group. It exposes its combatants and active subset without leaking the attribute map.
_Avoid_: Team view, side DTO

**Duelmon Combat Report**:
A human-readable text projection of a Duelmon Combat View for the minimal screen and the basic history. It renders only the state the current slice exposes, read from the combat snapshot it receives: the initial state and every action successor produce the same kind of report, including current and maximum HP, the primary status with the sleep and toxic counters, the six stat stages with their signed values, Moves, and their remaining and maximum PP; a Move with no uses left adds the shared `no uses left` marker to its line. Keeps no manual copy of the combat.
_Avoid_: Log formatter, screen model

**Duelmon Combat History**:
Ordered, serializable record of what happened in a Duelmon combat. Each entry keeps the canonical `Combat` snapshot it records; the history never replaces the Combat as the source of truth. Recording a turn appends one action entry per resolved action, in resolution order, then one faint entry immediately after an action whose real damage leaves its target at zero hit points or below, and one result entry only when the resolution carries an outcome. It never records a declaration the turn skipped, a faint the history already contains, or a result while the combat continues. It exposes `lines()` and `toString()` as a read-only chronological text projection of its entries, separated by one blank line, without keeping a separate manual log.
_Avoid_: Combat log file, event store

**Duelmon Combat History Entry**:
One immutable item of the Duelmon Combat History. Its `kind` is `start`, `action`, `faint`, or `result`. A start entry carries only the serialized `Combat` primitives and the readable report text. An action entry carries `kind: 'action'`, the actor, Move, target, zero-based order in the turn, declared Move priority, actor Speed, random tie-break flag, optional `missed` (present only when the action missed, read from its real `move-missed` event), optional damage and effectiveness (present together only when the action dealt damage, read from its real `move-used` event instead of recomputed from state), and optional stat-stage changes (one per real `attribute-modified` event, with the attribute key, the combatant, and the stage before and after), plus the snapshot and report of the action's successor Combat. A faint entry carries `kind: 'faint'` and the fainted combatant identifier. A result entry carries `kind: 'result'` and either a draw or a victory with the winning group. The payload fields are present exactly when the entry kind matches them, so a start entry keeps all of them absent. Action text explains the order with priority and both Speeds or the random tie, when the action dealt damage, one readable outcome line for the damage and effectiveness, one readable line per stat-stage change, and, when the successor snapshot carries Move PP, one line with the remaining and maximum uses of the resolved Move. Every entry text is player-readable English without internal formulas and reuses the report for its snapshot.
_Avoid_: Log line, message

**Duelmon Combat Start**:
The start contract that resolves Phase 1 content references into a validated initial Combat. It derives Gen 1 battle attributes, initializes the stat stages, primary status, and counters, rejects unknown or unsupported content, aggregates every failure, and never returns a partial combat.
_Avoid_: Battle bootstrap, battle factory, initial-state builder

**Phase 2 Move Support**:
The subset of Moves a Phase 2 combat may start with: the selected content moves. A damaging Move may have accuracy below 100, must target a single opponent, and carries no primary status, stat-stage, or secondary effect and no unsupported flag. A Status Move is accepted only when its sole effect is a stat-stage change, applied to the user or to a single opponent; any other Status Move stays outside. A declared priority is allowed and may be positive; the catalog maps the declaration into the neutral Move, so the policy never reads the private dataset.
_Avoid_: Supported moves, content allowlist

**Duelmon Type Chart**:
The validated value object behind the catalog's `typeMultipliers`. It owns the complete fifteen-defender, fifteen-attack relation table so actions never handle a lazy chart error.
_Avoid_: Effectiveness helper, type matrix

**Move Effect**:
The captured status, stat-stage, or secondary effect of a Move. Effects are schema-driven data, not executable callbacks; unsupported effects are rejected or reported as ignored.
_Avoid_: Move callback, hardcoded effect

**Move Target**:
The neutral taxonomy that maps a Showdown target selector to single-opponent, all-opponents, self, own-side, random-opponent, all-adjacent, or scripted behavior.
_Avoid_: Showdown target string, raw target

**Use Move Action**:
The Duelmon action that resolves one Move from a combatant against its declared target. Both categories consume PP and share the accuracy flow; damaging Moves resolve immunity and damage, while a Status Move whose only effect is a stat-stage change resolves without damage, draws no damage randomness, applies the declared stages to the user or the target with saturation, and emits one Attribute Modified event per change. Primary status, secondary effects, and volatile states stay outside the slice.
_Avoid_: Attack action, skill resolution

**Use Move Resolution**:
The value object that resolves the Move, species, combatants, types, multipliers, target, and captured effects for one `useMove` action before randomness is drawn.
_Avoid_: Input parser, preflight

**Gen 1 Damage Slice**:
The implemented subset of the original damage formula: base damage, STAB, one truncation per defender type, and the random factor, with a minimum of one damage for non-immune hits.
_Avoid_: Full battle engine, combat simulator

**Use Move Mechanics**:
The generation-specific seam behind the Use Move Action. It reads battle stats, owns the accuracy draw for both categories and the damage random factor, and calculates damage; a Status Move resolves accuracy without drawing damage, and status-condition draws live in Gen 1 Status Mechanics.
_Avoid_: Damage utility, formula helper

**Gen 1 Accuracy**:
The Gen 1 accuracy rule: the accuracy and evasion stages combine as `clamp(accuracyStage - evasionStage)` and scale the catalog accuracy with `(3 + stage) / 3` or `3 / (3 - stage)`, from 1/3 to 3, truncated and clamped to 1..100. A Move below the resulting 100 draws once against that accuracy with the combat RandomPocket, while an always-hitting or full-accuracy Move skips the draw; it advances and preserves the combat random state.
_Avoid_: Hit helper, accuracy utility

**Gen 1 Status Mechanics**:
The generation-specific seam for primary status conditions and secondary status effects. It owns status immunities, sleep duration, and status chance draws.
_Avoid_: Status utility, status resolver

**Move PP**:
The per-combatant `movePp` battle attribute: one record per known Move with its identifier, current uses, and maximum uses. The catalog's `pp` remains the maximum.
_Avoid_: Mana, energy

**Move Availability**:
The rule that a Move can be declared only while its Move PP record has uses left. It reads the current uses of the battle state instead of the catalog maximum, treats a combat without Move PP as available, and applies the same way to the selectable Move list and the turn declaration. A Move with no uses left is reported with `no uses left` and never replaced by a default Move; a combatant with no available Move has no resource fallback in Phase 2.
_Avoid_: Move permission, cooldown

**Status Condition**:
A primary battle status: burn, freeze, paralysis, poison, sleep, or toxic. A combatant has at most one, carried by the `status` attribute plus its counters. A started combat carries `none` with zero sleep turns and a zero toxic counter; ordinary poison has no counter.
_Avoid_: Ailment, debuff

**Stat Stage**:
A battle attribute in the -6..+6 range for attack, defense, special, speed, accuracy, or evasion. A started combat carries every stage at zero; the start rejects a stage outside the range, and the view saturates one read from a raw snapshot. Attack, defense, special, and speed multiply their battle stat by the Gen 1 percentage of the stage, from 25% at -6 to 400% at +6 with 100% at 0, and truncate the result; accuracy and evasion combine into one difference that scales the Move accuracy from 1/3 at -6 to 3 at +6. A stage change saturates at -6 and +6, so it never leaves the range, and it is emitted as an Attribute Modified event.
_Avoid_: Stat modifier, buff

**Duelmon Combat Turn**:
The ordered resolution of the actions declared for one turn, implemented by the `DuelmonCombatTurn` service. It receives the two validated declarations, orders them by Move priority and battle Speed, resolves each declared action through the Combat Engine with the successor Combat of the previous one, skips an actor that no longer has positive hit points, and returns a Duelmon Combat Turn Result with one Combat Resolution whose events are merged and renumbered in turn order. An exact priority and Speed tie consumes the combat RandomPocket, and the advanced state is carried into the successor Combat. It stops at the action that completes the battle, keeps the engine outcome and winner, and never resolves, emits events for, or consumes PP or randomness for the remaining declaration. A turn over a combat that is already completed is rejected before validating the declarations, so no action is accepted after the end. Stat stages, paralysis, and switching priority are not applied.
_Avoid_: Game loop, round, battle manager

**Duelmon Combat Turn Result**:
The value returned by a successful Duelmon Combat Turn: the single Combat Resolution with the merged and renumbered events, plus the actions the turn actually resolved in their real order. A declaration that was skipped or never reached is absent from the actions.
_Avoid_: Turn report, resolution wrapper

**Duelmon Combat Turn Action**:
One action a Duelmon Combat Turn actually resolved, carrying the actor, Move, and target identifiers, its zero-based order in the turn, the declared Move priority, the actor Speed read from the state used to order the turn, whether a random tie-break decided an equal priority and Speed tie, whether it missed as read from its real `move-missed` event, the damage and effectiveness read from its real `move-used` event when it dealt damage, and the Combat snapshot produced by that action. The action order is the canonical order the history records.
_Avoid_: Action log line, event projection

**Duelmon Turn Order**:
The order the turn applies to the combatants that declare an action: higher Move priority first, then higher effective Speed, and an exact tie of both resolved with the combat RandomPocket. It reads `priority` from the validated declared Move and multiplies the battle `speed` by the Speed stage before comparing, consumes randomness only for a tie, and does not apply paralysis, switching priority, or a fixed position tie-break.
_Avoid_: Initiative, fixed tie-break, Phase 1 speed order

**Duelmon Turn Declaration**:
The parsed input of one declared turn action: one actor, one Move, and one target. Phase 1 declarations use the `combatant` target scope; validation restricts the target to an active combatant of the only opposing group, or to the actor itself when the Move targets the user, requires the Move to have uses left, and rejects before any action, randomness, or state change. Validation lives in `DuelmonTurnDeclaration` and runs at the plugin boundary for `useMove` bindings. A declaration is input, not state; it is never stored in `Combat` and has no pending or confirmed variant.
_Avoid_: Pending action, selected move state, action queue item

**Duelmon Turn Declarations**:
The two validated declarations of one Phase 1 turn, one per combat group. The set parses each raw declaration through the single-declaration contract, applies the Move Availability rule and the Phase 1 Move Support policy at the turn boundary, requires a strict one-versus-one combat, rejects missing, extra, or duplicated declarations, and exposes the result in combat order without resolving anything. Speed ordering and resolution belong to the Duelmon Combat Turn service.
_Avoid_: Action queue, pending turn state, declaration list DTO

**Switch Action**:
The Duelmon action that changes the active subset of a Combatant Group. It is not bound to a Move and is resolved from the plugin's discriminated input.
_Avoid_: Swap, replacement

**Unsupported Move**:
A Move whose captured effect or target is outside the implemented slice; the action rejects it with a structured failure instead of approximating it.
_Avoid_: Unimplemented move

**Ignored Move Effect**:
A captured effect that the current slice acknowledges but does not apply, such as a volatile secondary status. The action emits a Move Effect Ignored event.
_Avoid_: Silent no-op

**Modify Attribute Action**:
The Duelmon action that sets, adds, or subtracts one declared attribute on a Combat, Combatant Group, or Combatant, optionally gated by one deterministic probability draw.
_Avoid_: Stat change, damage action

**Attribute Catalog**:
The project-level list of Attribute Definitions injected into the Duelmon Combat Plugin to validate and saturate target attributes.
_Avoid_: Attribute registry, stat table
