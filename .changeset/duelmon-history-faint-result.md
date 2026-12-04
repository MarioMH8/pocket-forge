---
---

Record the real faint and final result in the Duelmon combat history. `DuelmonCombatHistory.recordTurn` now appends a faint entry immediately after an action whose real damage leaves its target at zero HP or below, and a result entry only when the resolution carries an outcome, without duplicating faints or inventing a winner while the combat continues.
