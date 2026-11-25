# Proposal

## Why

Tests are colocated with source in every workspace (73 files under `src/`), which mixes test code into
the compiled output of the shared packages and leaves gaps in tooling. Packages compile their specs
into `dist/` and then exclude them from the tarball with negated `files` patterns. The panel's specs
are excluded from both typecheck and lint, so they never get type or lint checks. Each package's own
`test/` directory separates test code from runtime code. Every package's typecheck and lint then
also cover its tests.

## What Changes

- Every workspace with tests (`apps/api`, `apps/panel`, `packages/cli`, `packages/contracts`,
  `packages/plugin-sdk-server`, `packages/plugin-sdk-panel`) gets a `test/` directory that mirrors
  `src/`. Each `*.spec.ts`, `*.integration.spec.ts`, and `*.test.ts` moves from `src/<path>` to
  `test/<path>`. The file name suffix keeps identifying the test kind.
- Compiled packages split their TypeScript config:
  - `tsconfig.json` covers `src` and `test` for the IDE, typecheck, and test compilation, and emits
    to `dist-test/`.
  - `tsconfig.build.json` covers only `src` and emits to `dist/`.
  - `build` and `dev` use `tsconfig.build.json`.
  - `test` compiles with `tsconfig.json` and runs `dist-test/test/**/*.spec.js`.
- Compiled packages no longer need the `!dist/**/*.spec.*` and `!dist/**/*.test.*` patterns in
  `files`, because `dist/` no longer contains tests. Those patterns are removed.
- `apps/api`:
  - Jest roots move to `test/`, and coverage keeps reading `src/`.
  - The `node:test` script points at `test/plugins/`.
  - Relative imports and `jest.mock` paths are rewritten.
- `apps/panel` runs tests from `test/`. Its specs join `vue-tsc` typecheck (via
  `allowImportingTsExtensions`) and ESLint.
- ESLint test-file overrides, `.gitignore`, Turbo `test` outputs, and `clean` scripts account for
  `test/` and `dist-test/`.
- The "colocate unit tests" rule in `.claude/rules/api.md` and `.cursor/rules/api.mdc` is
  replaced by the per-package `test/` convention.

No runtime behavior, API, database, or published package contents change.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

None. This is a repository layout and tooling change. The existing `package-distribution` requirement
that tarballs contain no compiled tests still holds, and now holds by construction. The change sets
`skip_specs: true`.

## Impact

- **Files moved:** all 73 tracked test files across six workspaces, plus `apps/api/test/` already
  hosting the e2e spec.
- **Config:** `package.json` scripts, `files`, and the api `jest` block. Package `tsconfig.json` and
  new `tsconfig.build.json` files, the panel `tsconfig.json`, and ESLint configs for api, panel, cli,
  plugin-sdk-server, and plugin-sdk-panel. Also root `.gitignore` and `turbo.json`.
- **Agent rules:** `.claude/rules/api.md` and its `.cursor/rules/api.mdc` mirror.
- **Published packages:** tarball contents are unchanged, but `package.json` `files` and build
  scripts change. A patch changeset is required for the `@abinest/*` packages.
- **Out of scope:** `packages/logger`, `eslint-config`, and `tsconfig` have no tests and are not
  touched. Adding test, lint, or typecheck jobs to CI is a separate change.
