---
---

Record the Phase 2 turn order in the history and enforce the Phase 2 move-support policy at the turn boundary. `DuelmonCombatTurnAction` and action history entries expose the zero-based order, declared Move priority, actor `speed`, and random `tieBreak`, and the readable text explains the order with priority, both Speeds, or the random tie. `DuelmonTurnDeclarations.receive` accepts positive priority and rejects Status and other unsupported Moves with a structured `rejected` failure on `input.moveId`, while the generic declaration validation and plugin keep their own contracts.
