# Tasks

## 1. Shared wiring

- [x] 1.1 Add `dist-test/` to the root `.gitignore` and verify `git check-ignore packages/cli/dist-test/x` matches
- [x] 1.2 Add `outputs: ["dist-test/**"]` to the `test` task in `turbo.json` and verify `pnpm exec turbo run test --dry=json` parses without errors

## 2. Compiled packages (`contracts`, `plugin-sdk-server`, `plugin-sdk-panel`, `cli`)

Apply D2 and D5 to each package. Verify each package with `pnpm exec turbo run lint typecheck test build --filter=<package>` before moving on.

- [x] 2.1 `packages/contracts`: `git mv` `src/plugins/*.spec.ts` to `test/plugins/`, rewrite relative imports to `../../src/plugins/*.js`, add `tsconfig.build.json` (`include: [src]`, `rootDir: src`, `outDir: dist`), set `tsconfig.json` to `include: [src, test]`, `rootDir: .`, `outDir: dist-test`, point `build`/`dev` at `tsconfig.build.json`, set `test` to `tsc -p tsconfig.json && node --test "dist-test/test/**/*.spec.js"`, set `clean` to remove `dist` and `dist-test`, set `files` to `["dist"]`, add `dist-test/**` to ESLint ignores; verify with the turbo command above and confirm `dist/plugins/engines.js` still exists after build
- [x] 2.2 `packages/plugin-sdk-server`: same steps for `define-plugin.spec.ts` and `run-prisma-migration.spec.ts`, retarget the ESLint spec override to `test/**/*.ts`; verify with the turbo command above
- [x] 2.3 `packages/plugin-sdk-panel`: same steps for `define-panel-plugin.spec.ts` and `slots.type.test.ts`, retarget the ESLint spec override to `test/**/*.ts`; verify with the turbo command above, then temporarily delete one `@ts-expect-error` line in `test/slots.type.test.ts` and confirm `typecheck` fails, then restore it
- [x] 2.4 `packages/cli`: same steps for `build`, `cli`, `pack`, `panel-shared-deps` specs, retarget the ESLint spec override to `test/**/*.ts`; confirm `panelFixture` dirs land under `dist-test/` and are cleaned up; verify with the turbo command above
- [x] 2.5 For all four packages, verify `npm pack --dry-run` lists no `*.spec.*`, `*.test.*`, or `dist-test` entries and still lists `dist/index.js` and `dist/index.d.ts` (plus `dist/bin.js` for cli)

## 3. API (`apps/api`)

- [x] 3.1 `git mv` every `src/**/*.spec.ts` and `src/**/*.test.ts` to the mirrored path under `test/`, and verify `git ls-files apps/api/src | grep -E '\.(spec|test)\.ts$'` is empty
- [x] 3.2 Rewrite relative specifiers in moved files (static imports, `jest.mock`, `jest.requireActual`, dynamic `import()`) from `./x`/`../x` to the matching `../…/src/<dir>/x` path, and verify `pnpm --filter @abinest/api typecheck` passes
- [x] 3.3 In `test/messages/messages.service.spec.ts`, resolve the raw-SQL source check against `src/messages` instead of `__dirname`, and verify the test still reads all five source files (temporarily add `$queryRaw` to one to see it fail, then revert)
- [x] 3.4 Update the `package.json` `jest` block (`rootDir: "."`, `roots: ["<rootDir>/test"]`, `collectCoverageFrom: ["src/**/*.(t|j)s"]`, `coverageDirectory: "coverage"`) and the `test:plugin-host` paths to `test/plugins/*.test.ts`; verify `pnpm --filter @abinest/api test` runs the same number of Jest suites as before plus the two `node:test` files and the integration spec
- [x] 3.5 Verify `pnpm --filter @abinest/api test:e2e` still runs only `test/app.e2e-spec.ts` and `pnpm --filter @abinest/api test:cov` writes to `apps/api/coverage/`
- [x] 3.6 Verify `pnpm exec turbo run build --filter=@abinest/api` passes, lint reports no new findings versus the pre-move baseline (existing `src` and spec findings remain out of scope), and `apps/api/dist` contains no `*.spec.*` or `*.test.*` files

## 4. Panel (`apps/panel`)

- [x] 4.1 `git mv` `src/lib/*.spec.ts` to `test/lib/` and rewrite sibling imports to `../../src/lib/<name>.ts` (no `@/` alias); verify `pnpm --filter @abinest/panel test` after setting the script to `node --experimental-strip-types --test "test/**/*.spec.ts"` runs all 13 specs
- [x] 4.2 In `tsconfig.json` add `test/**/*.ts` to `include`, remove the `src/**/*.spec.ts` exclude, and set `allowImportingTsExtensions: true`; verify `pnpm --filter @abinest/panel typecheck` passes
- [x] 4.3 In `eslint.config.mjs` remove `src/**/*.spec.ts` from `ignores` and its justification comment, then fix any lint findings in `test/`; verify `pnpm exec eslint test` reports 0 errors (existing `src` lint errors remain out of scope) and lints the spec files (`pnpm exec eslint test --debug` lists them)
- [x] 4.4 Verify `pnpm --filter @abinest/panel build` passes

## 5. Conventions and release metadata

- [x] 5.1 Replace the "Colocate unit tests (`*.spec.ts`)" guidance in `.claude/rules/api.md` and `.cursor/rules/api.mdc` with the per-package `test/` convention (mirror `src/`, suffixes `.spec.ts` / `.integration.spec.ts` / `.test.ts` for `node:test` / `.e2e-spec.ts`); verify both files carry identical wording with `diff <(grep -A3 'test/' .claude/rules/api.md) <(grep -A3 'test/' .cursor/rules/api.mdc)`
- [x] 5.2 Add a patch changeset in `.changeset/` for the `@abinest/*` packages noting that tests moved out of `src/` and that `files` no longer needs spec exclusions; verify `pnpm changeset status` lists it

## 6. Integration check

- [x] 6.1 Run `pnpm exec turbo run lint typecheck test build` from the root and verify only the existing `api` and `panel` `src` lint failures remain, and verify `git ls-files | grep -E '/src/.*\.(spec|test)\.ts$'` returns nothing

## Workflow follow-up

- Commit the `git mv` renames separately from the content edits so Git keeps file history.
- Archive the change after review, once the changeset exists.
