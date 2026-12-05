---
---

Record the Phase 2 miss in the Duelmon combat history. `DuelmonCombatTurnAction`
exposes `missed` from the real `move-missed` event, action entries carry it with
no damage or effectiveness, and the readable text says `It missed.` Hydration
rejects a missed action that also carries damage or effectiveness.
