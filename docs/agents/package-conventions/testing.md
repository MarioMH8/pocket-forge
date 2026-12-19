# Testing

## Test runner

Tests run with Bun. Always use `--conditions=development` so the `"development"` export condition resolves to source files:

```bash
bun test --conditions=development
```

## Object Mother pattern

Every entity and use-case params has a Mother class in `mother/<layer>/`. Mothers use `@faker-js/faker` for random data and accept optional overrides.

```typescript
// mother/domain/entity.mother.ts
export default class EntityMother {
  static create(overrides?: { id?: string }): Entity {
    return Entity.create({ id: overrides?.id ?? faker.string.ulid() });
  }

  static fromPrimitives(overrides?: { id?: string }): Entity {
    return Entity.fromPrimitives({ id: overrides?.id ?? faker.string.ulid() });
  }
}
```

## Mock implementations

Mocks live in `mock/<layer>/` and use `vi.fn()` from `bun:test`. They extend the abstract repository class.

```typescript
// mock/domain/entity.repository.ts
export default class MockEntityRepository extends EntityRepository {
  findById = vi.fn<(id: EntityId) => Promise<Either<DomainError, Entity>>>();
  remove = vi.fn<(id: EntityId) => Promise<Either<DomainError, void>>>();
  upsert = vi.fn<(entity: Entity) => Promise<Either<DomainError, void>>>();
}
```

Use a mock when the test only needs to record calls or return a fixed value. When the double needs hand-written state or scripted behaviour, use a double in `tests/support/doubles/` instead.

## Test support

`tests/support/` is the internal home for reusable test scaffolding in one package or plugin. `mother/` keeps the Object Mother data factories and `mock/` keeps the `vi.fn` doubles; everything else lives here.

```text
tests/
├── domain/          # mirrors src, contains only test cases
├── application/
├── infrastructure/
└── support/         # internal: no package export, no barrel, not published
    ├── assertions/  # static EitherAssertions methods
    ├── doubles/     # hand-written Fake*/Stub* port doubles (no vi.fn)
    ├── builders/    # static data and scenario builder classes
    └── helpers/     # static CombatAccessors methods
```

### Decision table

| Piece | Home |
| --- | --- |
| Domain data factory with faker, reusable across packages | `mother/<layer>/` |
| `vi.fn` implementation of an abstract repository or port | `mock/<layer>/` |
| Data or scenario builder with defaults and overrides | `tests/support/builders/` |
| Hand-written stateful or scripted port double | `tests/support/doubles/` |
| Assertion helper (`errorsOf`, `expectError`, `expectRejected`) | `tests/support/assertions/` as static `EitherAssertions` methods |
| Data accessor (`combatantPower`, `hpOf`, `eventAttackerIds`) | `tests/support/helpers/` as static `CombatAccessors` methods |

Choose the smallest home that fits. A factory that only one package uses does not belong in `mother/` unless a Mother already exists for that entity, and a helper that only one test file uses stays in that file.

A class that composes a plugin, an engine or a concrete combat is a **builder**, not a Mother. Mothers build deterministic domain data; builders assemble collaborators and scenarios from that data. `DuelmonCombatBuilder` composes the Duelmon plugin, its rules and a concrete combat, so it lives in `tests/support/builders/` even though it seeds itself from `DuelmonDatasetMother`.

### Rules

- **Static class methods only.** Every builder, double, assertion and accessor is a `static` method on an exported class, called as `Class.method(...)`. Never export a loose function, an arrow constant or a module-level singleton.
- **No one-line wrappers.** A builder whose body is a single delegation, such as a `damage()` helper that only returns `Gen1Damage.calculate(input).amount`, adds an indirection the test does not need. Call the production method directly when the call site stays readable.
- **No barrel.** `tests/support/` and its subfolders have no `index.ts`. Import the file directly by relative path so the dependency graph stays explicit.
- **Internal.** No `package.json` export, no `tsconfig` path, no `files` entry: the folder is excluded because packages publish `files: ["dist"]`. It is not published and never imported through `@pocket-forge/<package>/...`.
- **No cross-package imports.** A package's tests never import another package's `tests/support/`. If reuse appears later, promote pure data to `mother/` or add an explicit export entrypoint.
- **`bun:test` is confined to `assertions/`.** Builders, doubles and helpers must not import `bun:test`; only assertion helpers call `expect`.

### Naming

| Kind | File | Class |
| --- | --- | --- |
| Builder | `tests/support/builders/<slug>.builders.ts` | `<Thing>Builder`, static methods |
| Double | `tests/support/doubles/<slug>.fakes.ts` | `Fake<Port>` or `Stub<Port>` |
| Assertion | `tests/support/assertions/<topic>.assertions.ts` | `EitherAssertions` or `<Topic>Assertions` |
| Helper | `tests/support/helpers/<topic>.accessors.ts` | `CombatAccessors` or `<Topic>Accessors` |

A file may export several classes when they are the same kind and serve one purpose. A file with a single class uses the default export. A `*.test.ts` file never declares a `*Builder` or `*Fixture` class: reusable builders belong in `tests/support/builders/`.

```typescript
// tests/support/builders/combat-start.builders.ts
import { Combat } from '@pocket-forge/combat/domain';

import DuelmonCombatStartBuilder from './duelmon-combat-start.builders';

export default class CombatStartBuilder {
  static combat(overrides?: { opponentHp?: number; playerHp?: number }): Combat {
    const primitives = DuelmonCombatStartBuilder.primitives();

    primitives.groups[0].combatants[0].attributes.hp = overrides?.playerHp ?? 100;
    primitives.groups[1].combatants[0].attributes.hp = overrides?.opponentHp ?? 100;

    return Combat.fromPrimitives(primitives);
  }

  static declaration(
    actorId: string,
    moveId: string,
    targetId: string
  ): {
    actorId: string;
    moveId: string;
    target: { id: string; scope: 'combatant' };
  } {
    return { actorId, moveId, target: { id: targetId, scope: 'combatant' } };
  }
}
```

```typescript
// tests/support/helpers/combat.accessors.ts
import type { Combat } from '@pocket-forge/combat/domain';
import { DuelmonCombat } from '@pocket-forge/duelmon/domain';

export default class CombatAccessors {
  static eventAttackerIds(events: readonly { payload: Record<string, unknown>; type: string }[]): string[] {
    return events.filter(event => event.type === 'move-used').map(event => String(event.payload.attackerId));
  }

  static hpOf(combat: Combat, combatantId: string): number {
    const combatant = DuelmonCombat.fromCombat(combat)
      .groups()
      .flatMap(group => group.combatants())
      .find(candidate => candidate.id === combatantId);

    if (!combatant) {
      throw new Error(`Missing combatant "${combatantId}"`);
    }

    return combatant.hp;
  }
}
```

```typescript
// tests/support/assertions/either.assertions.ts
import { expect } from 'bun:test';

export default class EitherAssertions {
  static expectError(errors: readonly { reason: string }[], expected: { path?: string; reason: string }): void {
    expect(errors).toHaveLength(1);
    expect(errors[0]?.reason).toBe(expected.reason);

    if (expected.path !== undefined) {
      expect(errors[0]?.path).toBe(expected.path);
    }
  }
}
```

## Test structure

- **Domain tests**: no mocks — test entities, value objects, and events directly.
- **Application tests**: use mock repositories and `BunMockEventBus` from `@hexadrop/event/bus/mock/bun`.

```typescript
describe('CreateEntityCommandHandler', () => {
  it('persists the entity and publishes created event', async () => {
    const repository = new MockEntityRepository();
    repository.upsert.mockResolvedValue(Either.right());
    const eventBus = new BunMockEventBus();
    const handler = new CreateEntityCommandHandler(repository, eventBus);
    const command = CreateEntityCommandMother.create();

    const result = await handler.run(command);

    expect(result.isRight()).toBe(true);
    eventBus.assertPublishedEvents(new EntityCreatedEvent(command.id));
  });
});
```
