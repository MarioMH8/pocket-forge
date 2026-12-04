---
---

Extend the basic Duelmon combat history entry format with `faint` and `result` entries and optional action `damage` and `effectiveness`. `DuelmonCombatHistoryEntry` gains `faint(combat, faint)` and `result(combat, result)` factories plus detached `faint` and `result` getters, and hydration now enforces one payload per entry kind, start/action compatibility, and the damage/effectiveness pair.
