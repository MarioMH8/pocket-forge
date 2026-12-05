---
---

Reject a `useMove` declaration whose Move has no uses left with a `rejected`
error and `Move "<id>" has no uses left`. Validation runs before ordering, so the
combat and the random state stay untouched and no default Move resolves.
