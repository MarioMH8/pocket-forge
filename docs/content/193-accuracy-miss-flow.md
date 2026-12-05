# Phase 2 accuracy and miss flow

> Epic: #82 — Esqueleto de una batalla Gen 1
> Parent story: #190
> Task: #193 — Definir el flujo de precisión y fallo de la Fase 2
> Unblocks: #194

## Scope and privacy

This document is internal to the Duelmon plugin. It defines how a Phase 2
damaging Move passes or fails its accuracy check, which randomness it consumes,
and how a miss differs from immunity or zero damage.

It covers the base accuracy stored in the catalog. Accuracy and evasion stages
arrive with the Phase 3 stat-stage slice; a Phase 2 check never reads
`accuracyStage` or `evasionStage`.

## Decision

A Phase 2 Move resolves in this order:

1. Resolve the attacker, target, Move, species, types, and type multipliers.
2. Stop before any draw when the type multiplier is `0`; the target is immune.
3. When the Move can miss, draw against its catalog accuracy with the combat
   `RandomPocket`.
4. On a failed draw, stop the Move without damage, effects, or a faint.
5. On a successful draw, draw the Gen 1 damage factor and resolve the hit.

The accuracy check is owned by `Gen1UseMoveMechanics`. `UseMoveAction` owns the
target, catalog, immunity, randomness threading, HP update, and events.

## Accuracy source

Accuracy is the catalog value expressed as a percentage from `1` to `100`.
`DuelmonCatalogMapper` maps a dataset `accuracy` of `true` to accuracy `100`
and `alwaysHits: true`; a numeric dataset value keeps that number and
`alwaysHits: false`.

A Move with `alwaysHits: true` skips the accuracy draw entirely. A Move with
`alwaysHits: false` and accuracy below `100` draws once with
`RandomPocket.chance(accuracy / 100)`. In Phase 2 a numeric accuracy of `100`
cannot fail, so it skips the draw as well; Phase 3 re-evaluates that rule when
accuracy and evasion stages arrive.

## Random state

The accuracy draw uses the `RandomPocket` carried by the combat that starts the
action, never a module singleton or a parallel log.

- A miss keeps the advanced state in the successor Combat, so the next action
  and the next turn continue from the same sequence.
- A hit keeps the accuracy advance and adds the 217–255 damage factor to the
  same sequence.
- An always-hitting or full-accuracy Move skips the accuracy advance and only
  consumes the damage factor when it hits.
- An immune target stops before any draw and keeps the random state unchanged.
- A turn-order tie may already have advanced the state before the first action;
  the action receives that advanced state.

Because every draw is threaded through the successor Combat, the same starting
point and the same declarations always produce the same hit or miss, the same
damage, and the same final random state.

## Failure, immunity, and zero damage

The three outcomes are deliberately different:

| Outcome | Event | Damage | Effectiveness | Faint |
| --- | --- | --- | --- | --- |
| Miss | `move-missed` | absent | absent | no |
| Immune | `move-used` with `damage: 0` | `0` | `0` | no |
| Hit with zero damage | `move-used` with `damage: 0` | `0` | non-zero | no |

A miss applies no damage, no primary or secondary effect, no stat-stage change,
and no weakening. The other action declared for the turn still resolves
normally; a miss consumes only its own accuracy draw and never cancels the
turn.

## History

The history records one action entry for a miss and explains it with a readable
line. The entry keeps no damage and no effectiveness, so the report cannot show
a hit that did not happen. A later leaf adds the miss payload and text to the
entry contract.

## What Phase 2 does not apply

- Accuracy and evasion stages.
- Stage, status, or item modifiers to accuracy.
- Critical hits.
- Moves outside the explicit Phase 2 content set.

The Phase 2 content set gains at least one Move with accuracy below `100` and
keeps always-hitting Moves for comparison, as defined by #194.

## Acceptance criteria

- [x] The accuracy and miss rule is documented.
- [x] `alwaysHits` Moves do not consume the accuracy draw.
- [x] Full-accuracy Moves do not consume the accuracy draw in Phase 2.
- [x] The accuracy draw uses the combat random state.
- [x] A miss is distinguished from immunity and zero damage.
- [x] Accuracy and evasion stages are excluded.

## References

- [Epic #82 — Esqueleto de una batalla Gen 1](https://github.com/MarioMH8/pocket-forge/issues/82)
- Parent story #190 — Permitir que los movimientos fallen.
- Task #193 — Definir el flujo de precisión y fallo de la Fase 2.
- [Combat plugin roadmap](../grill/0003-combat-plugin-roadmap.md) — Q12.
- [Duelmon glossary](../../plugins/duelmon/CONTEXT.md).
