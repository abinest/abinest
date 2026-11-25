# Design

## Context

See proposal.md for why this change is needed. The current setup differs by workspace:

| Workspace | Runner | How tests are found today |
|---|---|---|
| `apps/api` | Jest (`ts-jest`), plus `node:test` via `ts-node` for `plugin-host.test.ts` and `plugin-watcher.test.ts` (Jest cannot load ESM-only chokidar), plus a separate Jest config for e2e | `package.json` `jest.rootDir: "src"`, `testRegex: ".*\\.spec\\.ts$"`. Integration specs are split by the `.integration.spec.ts` suffix. `test/jest-e2e.json` matches `.e2e-spec.ts$`. |
| `apps/panel` | `node --experimental-strip-types --test` | Shell glob `src/lib/*.spec.ts`. Specs import siblings with explicit `.ts` extensions, so `tsconfig.json` excludes them and ESLint ignores them. |
| `packages/cli`, `contracts`, `plugin-sdk-server`, `plugin-sdk-panel` | `node --test` on compiled JS | `tsc -p tsconfig.json` (`rootDir: src`, `outDir: dist`) compiles specs next to runtime code. `test` runs `dist/*.spec.js`, or `dist/**/*.spec.js` in contracts. `files` uses negated patterns to keep specs out of the tarball. |

The `api` `tsconfig.json` has no `include`, so it already covers `test/`. `tsconfig.build.json`
already excludes `test`. ESLint uses `projectService` everywhere, so a file must belong to a
`tsconfig.json` to be linted.

## Goals / Non-Goals

**Goals:**
- Tests live under `<workspace>/test/`, mirroring `src/` paths one-to-one.
- `dist/` contains only runtime output, by construction rather than through `files` exclusions.
- Every test file is covered by its workspace's `typecheck` and `lint`, including the panel specs
  and the type-only `slots.type.test.ts`.
- Each package's `test` script compiles what it runs, instead of relying on a previously built `dist/`.

**Non-Goals:**
- Changing test runners, assertions, or test content beyond import and path fixes.
- Adding test, lint, or typecheck jobs to CI.
- Touching `packages/logger`, `eslint-config`, or `tsconfig`, which have no tests.

## Decisions

### D1. Mirror `src/` and keep the suffix as the test-kind marker

`src/plugins/plugins.service.spec.ts` moves to `test/plugins/plugins.service.spec.ts`. No
`unit/`, `integration/`, or `e2e/` folders are added. Scripts already select test kinds by suffix:
`.integration.spec.ts`, `.test.ts` for `node:test`, and `.e2e-spec.ts`. Folders would encode the same
information twice. The regexes do not collide: `.*\.spec\.ts$` needs a dot before `spec`, so it does
not match `app.e2e-spec.ts`.

Because `test/<dir>` has the same depth as `src/<dir>`, `__dirname`-relative paths that climb out of
the workspace keep working unchanged. Examples are `host-versions.spec.ts` climbing to the repo root
and the integration spec loading `apps/api/.env`.

*Alternative:* a type-based layout (`test/unit/...`). Rejected because it duplicates the suffix and
breaks the 1:1 lookup from a source file to its test.

### D2. Compiled packages: `tsconfig.json` for dev/test, `tsconfig.build.json` for publish

```mermaid
flowchart LR
  subgraph pkg[packages/cli]
    SRC[src/**/*.ts]
    TST[test/**/*.spec.ts]
  end
  TSC[tsconfig.json<br/>include: src, test<br/>rootDir: .<br/>outDir: dist-test]
  TSB[tsconfig.build.json<br/>extends tsconfig.json<br/>include: src<br/>rootDir: src<br/>outDir: dist]
  SRC --> TSC
  TST --> TSC
  SRC --> TSB
  TSC -->|typecheck: tsc --noEmit| TC((typecheck))
  TSC -->|test: tsc then node --test| DT[dist-test/src/*.js<br/>dist-test/test/*.spec.js]
  DT --> RUN((node --test<br/>dist-test/test/**/*.spec.js))
  TSB -->|build / dev| DIST[dist/*.js + .d.ts]
  DIST --> TAR((npm tarball<br/>files: dist))
  IDE[TS language server] -.nearest tsconfig.json.-> TSC
```

- `tsconfig.json` uses `rootDir: "."`, so `dist-test/` mirrors the package. A test's
  `../src/build.js` import resolves to `dist-test/src/build.js` after compilation, with no path
  mapping.
- `tsconfig.build.json` keeps `rootDir: "src"`, so `dist/` keeps its current layout. This matters
  for `main`, `types`, `bin`, and the contracts subpath export `./plugin-engines` →
  `./dist/plugins/engines.js`.
- `build` and `dev` switch to `-p tsconfig.build.json`. `typecheck` keeps `-p tsconfig.json`, which
  now includes `test/`. `test` becomes `tsc -p tsconfig.json && node --test "dist-test/test/**/*.spec.js"`.
  Node's own glob is quoted, so shell globbing does not matter.
- `files` becomes `["dist"]`.

*Alternative:* add a `tsconfig.test.json` and keep `tsconfig.json` build-only. Rejected because
the TS language server only picks up the nearest `tsconfig.json`. Test files would fall into an
inferred project without the repo's strict options. ESLint `projectService` would also fail to
find them.

*Alternative:* run tests from TypeScript with Node type stripping. Rejected because package
sources use NodeNext `.js` import specifiers, which type stripping does not resolve to `.ts` files.

### D3. API: Jest roots move, coverage stays on `src`

`package.json` `jest` becomes `rootDir: "."`, `roots: ["<rootDir>/test"]`, with the same
`testRegex`. It also sets `collectCoverageFrom: ["src/**/*.(t|j)s"]` and
`coverageDirectory: "coverage"`, which is the same output location as today's `../coverage` from
`src`. `test/jest-e2e.json` is unchanged. `test:plugin-host` points at `test/plugins/*.test.ts`.
`tsconfig.json` and `tsconfig.build.json` already behave correctly.

Relative specifiers are rewritten from `./x` to `../../src/<dir>/x`, with depth depending on the
directory. This applies to static imports, `jest.mock(...)` paths (21 specs), and any dynamic
`import()` or `jest.requireActual` calls. Only one `__dirname` use reads source files:
`messages.service.spec.ts` checks service sources for raw SQL. It must resolve against `src/messages`
instead of its own directory.

### D4. Panel: specs join typecheck and lint

`tsconfig.json` adds `test/**/*.ts` to `include`, drops the `src/**/*.spec.ts` exclude, and sets
`allowImportingTsExtensions: true`. This is valid because `vue.json` sets `noEmit`. ESLint drops
`src/**/*.spec.ts` from `ignores` along with the comment that justified it. The `test` script
becomes `node --experimental-strip-types --test "test/**/*.spec.ts"`.

Specs must keep relative `../../src/lib/x.ts` imports and must not use the `@/` alias. Node runs
them directly and does not know Vite or tsconfig aliases.

A trial typecheck of all 13 current panel specs under these options reported zero errors.

### D5. Shared wiring

- Root `.gitignore` adds `dist-test/`. Turbo's `test` task declares `outputs: ["dist-test/**"]`.
  Package `clean` scripts remove `dist-test`.
- Package ESLint configs add `dist-test/**` to `ignores` and retarget spec overrides from
  `src/**/*.spec.ts` to `test/**/*.ts`. The api override already uses `**/*.spec.ts` and
  `**/*.test.ts` and needs no change. The api `plugin-worker-imports` rule is scoped to
  `src/plugins/worker/**`. Once the worker spec moves out, that rule's spec exemption becomes inert
  but harmless.
- `.claude/rules/api.md` and `.cursor/rules/api.mdc` replace "Colocate unit tests (`*.spec.ts`)"
  with the `test/` mirroring convention and suffix meanings. Both files change together.

## Risks / Trade-offs

- [Panel specs have never been linted] → They may surface real lint findings once parsed. Fixing
  them is in scope. They are limited to 13 files, and the typecheck trial was clean.
- [`cli` `panelFixture` creates temp dirs at `join(__dirname, "..", ".fixture-")`] → After the move
  this resolves under `dist-test/`. That directory is still inside the package, so `vue` resolves
  from `packages/cli/node_modules` as the comment intends. It is gitignored and removed by `clean`.
- [Mass rename loses blame history] → Move with `git mv` in a commit that only renames, before the
  path edits, so Git detects renames.
- [`tsc -p tsconfig.json` in `test` also emits `src` into `dist-test/`] → This adds a small
  compile-time cost but keeps relative imports identical between source and compiled tests.
- [A stale `dist/*.spec.js` from earlier builds lingers locally] → It no longer ships, because
  `files` drops the negations only after the build stops emitting specs. Developers can run `clean`.
  CI builds from a clean checkout.

## Migration Plan

This is a single PR with no runtime impact. Rollback is a revert. A patch changeset covers the
`@abinest/*` packages whose `package.json` (`files`, scripts) changes. Tarball contents are
otherwise identical, which `npm pack --dry-run` can confirm.
