# Package conventions

All packages in this monorepo follow the same layered structure and patterns. This document is the index — individual package `AGENTS.md` files link back here.

## Sections

- [Directory structure](package-conventions/directory-structure.md) — `src/`, `tests/`, `tests/support/`, `mother/`, `mock/` layout and barrel files.
- [Imports](package-conventions/imports.md) — absolute `@pocket-forge/*` imports and decorator/handler naming conventions.
- [Domain entities](package-conventions/domain-entities.md) — private constructor, static factory methods, domain events.
- [Repositories](package-conventions/repositories.md) — abstract classes, `Either` return types.
- [Application layer](package-conventions/application-layer.md) — commands, queries, handlers, and the event bus.
- [Testing](package-conventions/testing.md) — Object Mother pattern, mock implementations, test structure, `--conditions=development`.
- [Test support](package-conventions/testing.md#test-support) — `tests/support/` for scenario builders, hand-written doubles, `EitherAssertions` and `CombatAccessors`.
- [Dependencies](package-conventions/dependencies.md) — peerDependencies, pinned versions, tsconfig paths, package.json exports.

## Test support

Reusable test scaffolding that is not an Object Mother and not a `vi.fn` mock lives in `tests/support/` next to the tests it serves: `builders/` for data and scenario builders, `doubles/` for hand-written fakes and stubs, `assertions/` for static `EitherAssertions` methods and `helpers/` for static accessor classes such as `CombatAccessors`. It has no barrel and no `package.json` export, is not published, and is never imported across packages. The decision table and naming rules are in [Testing](package-conventions/testing.md#test-support).
