# Stat stages in damage, order, and accuracy

> Epic: #82 — Esqueleto de una batalla Gen 1
> User story: #233 — Aplicar cambios de características
> Task: #247 — Aplicar etapas al daño, al orden y a la precisión

## Scope and privacy

This change makes the six stat stages change the three places the issue names:
the damage of a damaging Move, the order of the turn, and the hit check. It
edits the Gen 1 mechanics seam and the turn order, and updates the tests that
previously pinned the absence of stages.

It does not add or apply stage changes from objects, abilities, or
transformations, and it does not render the stages in the history (#248).

## Decisions

- **Damage multiplies the battle stat before the formula.** The effective
  Attack, Defense, or Special is `floor(battleStat * percentage / 100)` using
  the Gen 1 table from #244. A Physical Move uses Attack and Defense; a Special
  Move uses Special on both sides.
- **The turn order compares effective Speed.** `DuelmonTurnOrder` multiplies
  the battle `speed` by the Speed stage before grouping and sorting. A change
  made in an earlier turn therefore changes the next turn's order; a change made
  during the current turn does not rewrite an order that was already built.
  The recorded action keeps the effective Speed that ordered it.
- **Accuracy and evasion combine once.** The mechanics computes
  `Gen1StatStages.accuracy(catalogAccuracy, attacker.accuracyStage,
  defender.evasionStage)`. A Move under the resulting 100 draws against that
  percentage; a Move whose resulting accuracy is 100, or that always hits,
  skips the draw, so a full-accuracy Move still never misses.
- **An unknown stage reads as zero.** The battle state always starts every
  stage at zero, and a raw snapshot without the attributes is read as neutral,
  so a combat created before this story keeps its behavior.
- **The Phase 2 tests are superseded, not deleted.** The scenarios that pinned
  "stages are ignored" now pin the opposite direction: a Speed stage reverses
  the order, and a negative accuracy stage with a positive evasion stage turns a
  hit into a miss. This is the behavior story #233 asks for.
- **Paralysis still does not participate.** It belongs to the primary status
  story, so the turn-order test only flips the stage half.
- **The history order sentence compares effective Speeds.** The action line
  reads the other combatant's Speed through the same stage multiplier, so the
  `Speed 280 > 24` sentence keeps explaining the order after a Speed stage
  exists instead of mixing an effective value with a raw one.

## Fixture and scenarios

The scenarios use the real catalog, the real plugin, and the real turn service:

1. a `+6` Speed stage with a slower combatant wins the order, and a `-2` Speed
   stage on a faster combatant loses it;
2. the Phase 2 order product scenario moves from `[opponent, player]` to
   `[player, opponent]` once the stages are applied, with effective speeds
   `[200, 15]`;
3. the accuracy product and resolution scenarios turn a hit into a miss with
   `accuracyStage: -6` against `evasionStage: +6` at a seed that hits the plain
   Move;
4. a positive Attack stage lowers the target's remaining HP with a Physical
   Move; a positive Defense stage raises it; a positive Special stage lowers it
   with a Special Move;
5. a negative accuracy stage plus a positive evasion stage turns a missable
   Status Move into a miss.

## Results

Executed on 2026-12-07:

| Command | Result |
| --- | --- |
| `bun test plugins/duelmon --conditions=development` | 574 pass, 0 fail |
| `bun run test` | 821 pass, 0 fail, 3929 expect() calls, 75 files |
| `bun run typecheck` | Pass |
| `bun run lint:ci` | Pass |

| Acceptance criterion | Test or evidence | Result |
| --- | --- | --- |
| Attack, Defense, and Special change the damage | `raises physical damage with a positive attack stage`; `lowers physical damage with a positive defense stage`; `raises special damage with a positive special stage` | pass |
| Speed changes the order | `applies the speed stage to the order`; `applies the speed stage before comparing the battle speed` | pass |
| Accuracy and evasion change the hit check | `applies accuracy and evasion stages to the hit check`; `applies accuracy stages to a missable Status Move` | pass |
| The formulas are documented | This record and the `Gen 1 Accuracy` and `Duelmon Turn Order` glossary entries | pass |
| No primary status or secondary effect is applied | The mechanics only reads the six stages; the status suite is unchanged | pass |

## Acceptance criteria

- [x] Attack, Defense, and Special change the damage.
- [x] Speed changes the order.
- [x] Accuracy and evasion change the hit check.
- [x] The formulas are documented.
- [x] No primary status or secondary effect is applied.

## References

- Epic #82 — Esqueleto de una batalla Gen 1
- User story #233 — Aplicar cambios de características
- Task #247 — Aplicar etapas al daño, al orden y a la precisión
- [Stat-stage rule](./244-stat-stage-rules.md)
- [Accuracy resolution](./194-accuracy-content.md)
- [Duelmon glossary](../../plugins/duelmon/CONTEXT.md)
