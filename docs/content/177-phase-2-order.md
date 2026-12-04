# Phase 2 turn order: priority, speed, and random tie

> Epic: #82 — Esqueleto de una batalla Gen 1
> Parent story: #176
> Task: #177 — Definir el orden de la Fase 2: prioridad, velocidad y empate aleatorio
> Unblocks: #178, #179

## Scope and privacy

This document is internal to the Duelmon plugin. It defines the order a Phase 2
turn applies to the combatants that declare an action: Move priority first, then
battle Speed, and a random tie-break driven by the combat `RandomPocket`.

It replaces the Phase 1 order documented in
[Phase 1 speed order](./123-speed-order.md): the fixed combatant-position
tie-break is no longer part of the turn order. It does not cover stat stages,
paralysis, switching priority, accuracy, PP, items, or fleeing. Those stay in
later phases or outside the current slice.

## Decision

The order is total and deterministic for the same starting point and the same
declarations:

1. the higher declared Move priority goes first;
2. when priority is equal, the higher battle Speed goes first;
3. when priority and Speed are equal, the order is decided by the combat
   `RandomPocket`.

A Move that does not declare a priority is treated as priority `0`. The
catalog already stores `priority` for every Move, so the neutral default is only
the absence of a positive or negative declaration.

## Priority source

Priority is read from the Move of the validated declaration, through
`DuelmonTurnDeclaration.move.priority`. The turn never accepts a loose priority
number: the declaration already resolved the Move against the catalog and the
actor loadout, so priority cannot disagree with the declared action.

A priority `+1` Move acts before a priority `0` Move even when its combatant is
slower. Priority is compared before Speed, so a faster priority `0` combatant
does not move first against a slower priority `+1` combatant.

## Speed source

Speed is read from the combatant battle state, through
`DuelmonCombatant.speed`, exactly as in Phase 1. The catalog declaration, the
species base stats, and any parallel copy are never used. Because the turn reads
the battle state from the snapshot that starts the turn, a transition that
changes `speed` changes the next order.

Stat stages and paralysis are not applied. A combatant with `speedStage: 6` or
`status: 'paralysis'` still compares its raw `speed` attribute.

## Random tie

Only an exact tie in priority and Speed consumes randomness. The turn takes the
`RandomPocket` from the combat that starts the turn, advances it for the tied
combatants, and threads the advanced state into the combat used to resolve the
first action. The final combat therefore carries the advanced `RandomPocket`,
and the next turn continues from it.

- With no tie, the order draws nothing and the `RandomPocket` state is
  unchanged.
- With a tie, the random state advances exactly once for the tie group, so the
  same starting point and the same declarations always produce the same order.
- The random state belongs to the combat, not to a module singleton or to a
  parallel replay log.

## Readable explanation

Every resolved action records its priority, its Speed, and whether a random
tie-break decided its position. The history renders the same values:

```text
player-emberling acted first with quick-jab on opponent-aquafin (Priority +1, Speed 48 < 70)
opponent-aquafin acted second with aqua-burst on player-emberling (Priority 0, Speed 70 > 48)
```

On an exact tie the line states that the order came from the random state:

```text
player-emberling acted first with ember-burst on opponent-aquafin (Priority 0 = 0, Speed 70 = 70, random tie-break)
```

The recorded order is the real resolution order. The history never recomputes
the order from a fixed position or from the event sequence.

## What the order does not apply

The Phase 2 order does not apply:

- `speedStage` stat stages;
- paralysis or any other status condition;
- switching priority;
- accuracy, PP, items, or fleeing;
- a fixed combatant-position tie-break.

These exclusions keep the Phase 2 slice verifiable and leave the later phases
with their own behaviour.

## Replaced behaviour

The Phase 1 fixed tie is no longer used. Under Phase 1, equal Speed was broken
by the combatant position in the `Combat`. From Phase 2 on, equal priority and
Speed are broken by the combat `RandomPocket`, so the same combat composition can
produce a different order with a different random state. The Phase 1 document
remains as the historical record of that slice, not as the current rule.

## Acceptance criteria

- [x] The priority → Speed → random tie rule is documented.
- [x] A Move without a declared priority is treated as priority `0`.
- [x] The document states that the Phase 1 fixed order is replaced.
- [x] Stat stages and paralysis are excluded.
- [x] The rule is understandable and verifiable from the document and the
  history text.

## References

- [Epic #82 — Esqueleto de una batalla Gen 1](https://github.com/MarioMH8/pocket-forge/issues/82)
- Parent story #176.
- Task #177 — Definir el orden de la Fase 2.
- [Phase 1 speed order](./123-speed-order.md).
- [Combat plugin roadmap](../grill/0003-combat-plugin-roadmap.md) — Q15.
- [Duelmon glossary](../../plugins/duelmon/CONTEXT.md).
