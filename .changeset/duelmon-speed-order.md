---
---

Order Phase 2 turns by declared Move priority, then battle Speed, and resolve an exact priority and Speed tie with the combat `RandomPocket`. `DuelmonTurnOrder` replaces `DuelmonSpeedOrder`, consumes randomness only for a tie, and keeps the advanced state in the successor Combat. Stat stages and paralysis are not applied.
