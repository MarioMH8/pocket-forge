# Directory structure

All packages in this monorepo follow the same layered structure.

```
packages/<name>/
├── src/                  # Production code only
│   ├── domain/           # Entities, value objects, domain events, repository abstractions
│   │   ├── event/        # Domain events (one file per event)
│   │   ├── repository/   # Abstract repository classes
│   │   └── index.ts      # Barrel: re-exports everything public
│   ├── application/      # Commands, queries, and their handlers
│   │   └── index.ts      # Barrel: re-exports everything public
│   └── infrastructure/   # Concrete implementations of repository abstractions
│       └── index.ts      # Barrel: re-exports everything public
├── tests/                # Test files, mirroring src/ layers
│   ├── domain/
│   │   ├── event/
│   ├── application/
│   ├── infrastructure/
│   └── support/          # Internal test scaffolding: no barrel, not published
│       ├── assertions/   # Static `EitherAssertions` methods
│       ├── doubles/      # Hand-written fakes and stubs of ports
│       ├── builders/     # Static scenario and data builders
│       └── helpers/      # Static accessor classes (e.g. `CombatAccessors`)
├── mother/               # Object Mother factories for tests
│   ├── domain/
│   │   └── index.ts      # Barrel: named re-exports
│   └── application/
│       └── index.ts      # Barrel: named re-exports
└── mock/                 # Mock implementations (vi.fn-based) for tests
    └── domain/
        └── index.ts      # Barrel: named re-exports
```

- `src/` contains **only production code** — no tests, no mothers, no mocks.
- `tests/`, `mother/`, and `mock/` are **development-only** and excluded from the published `dist/`.
- Every `src/`, `mother/` and `mock/` subdirectory has a barrel `index.ts` so imports work as `@pocket-forge/<package>/<layer>`. `tests/support/` is the exception: no barrel, imported by relative path.
- A package may publish additional implementation entrypoints beside the layers, such as `src/rules/` in `@pocket-forge/combat-engine`. They get their own `package.json` export and are not part of `./domain`.

## `tests/support/`

`tests/support/` holds reusable test scaffolding for a single package or plugin. It is **internal**: no barrel `index.ts`, no `package.json` export, not published, and never imported from another package's tests. Files are imported by relative path so the dependency graph stays explicit.

- `builders/` holds static classes that build data or a scenario with defaults and per-test overrides.
- `doubles/` holds hand-written fakes and stubs of ports, with no `vi.fn`.
- `assertions/` holds static `EitherAssertions` methods such as `errorsOf`, `expectError` and `expectRejected`.
- `helpers/` holds static accessor classes such as `CombatAccessors` with `combatantPower`, `hpOf` and `eventAttackerIds`.

`mother/` and `mock/` keep their current meaning: Object Mother data factories and `vi.fn` doubles. They are not replaced by `tests/support/`. See [Testing](testing.md#test-support) for the decision table that maps a piece of scaffolding to its home.
