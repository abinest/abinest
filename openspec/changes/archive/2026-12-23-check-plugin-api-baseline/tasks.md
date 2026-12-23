# Tasks

## 1. Branch

- [x] 1.1 Create git branch `feat/check-plugin-api-baseline` from the latest `origin/main` and verify `git status` shows it checked out with a clean tree

## 2. `@abinest/api-baseline` package scaffold

- [x] 2.1 Create `packages/api-baseline` following `packages/cli`. It needs:
  - `package.json`: version `0.2.0`, `bin: { "abinest-api-baseline": "./bin/abinest-api-baseline.js" }`, `files: ["bin", "dist"]`, the same `publishConfig` and `repository` as the other packages, and `typescript` as a dependency added with pnpm;
  - `bin/abinest-api-baseline.js`: a committed, executable file that only loads `dist/bin.js`, so pnpm links the command before the first build;
  - `tsconfig.json`, `tsconfig.build.json`, `eslint.config.mjs` (ignoring `bin/**`) and a `README.md`. The README describes `update`, `check`, `accepted.json` (keep entries few; an entry exempts the whole export) and the signature style rule.

  Verify `pnpm --filter @abinest/api-baseline build` emits `dist/bin.js`.
- [x] 2.2 Add the package to the `packages/` lists in `README.md` and `AGENTS.md`. Verify `node scripts/check-release-versions.mjs 0.2.0` still reports every package ready.

## 3. `update` command

- [x] 3.1 Implement reading the package's `package.json`:
  - take the `types` entry;
  - take the `workspace:*` dependencies, failing on a second typed subpath export or on a dependency whose `type` differs from the package's;
  - take `peerDependencies`;
  - support `--from <pkgDir>`.

  Verify with unit tests on fixture packages.
- [x] 3.2 Implement the copy:
  - copy `dist/**/*.d.ts` to `api-baseline/types/` and each dependency's declarations to `api-baseline/deps/<name>/`, dropping `.map` files and `sourceMappingURL` lines;
  - rewrite the specifiers of import declarations, export declarations and `import("...")` types that name a copied dependency, using the TypeScript parser.

  Verify with a fixture test that a rewritten baseline resolves its dependency to the copy and not to the live package.
- [x] 3.3 Write `peer-dependencies.json` when `peerDependencies` exist, and reset `accepted.json` to `[]`. Verify with fixture tests that a second `update` replaces the previous files completely.

## 4. `check` command

- [x] 4.1 Implement export classification over the baseline program:
  - plain type, generic type, literal or literal union, function or constant, literal tuple, class;
  - generic constraints copied from source text and qualified as in the design, failing with a tool error when one names an unexported local type.

  Verify with unit tests covering each kind, including a single-literal alias and the constraint forms of the seven generic type exports of the panel SDK.
- [x] 4.2 Implement the comparison:
  - share unchanged self-contained generic type aliases and `unique symbol` constants through an in-memory compiler host, as in the design;
  - generate `.api-check/check.ts` with the assertions of the design table, including the `keyof` assertion;
  - compile it through the compiler API with the package's `tsconfig.json` plus `noEmit` and `skipLibCheck`, failing when `strictFunctionTypes` is off;
  - map diagnostics to exports by line;
  - report missing exports from the export lists.

  Verify with fixture tests for each scenario of the "Every pull request is checked against the baseline" requirement. Include an unchanged fixture with an unexported conditional helper type and a `unique symbol` brand that passes, and the same fixture with the helper changed that fails.
- [x] 4.3 Verify membership rules and parameter direction with fixture tests:
  - an added slot id passes when the baseline type is a single literal;
  - a removed union member fails;
  - a new required field in a type passed to a host function declared as a property fails;
  - a new field in a type passed to a plugin callback declared as a method passes.
- [x] 4.4 Implement validation and filtering of `accepted.json`: fail on an unknown export, a duplicate or an empty reason. Verify with fixture tests for the accepted-list scenarios.
- [x] 4.5 Implement the peer dependency comparison, naming each added, removed or changed entry. Verify with fixture tests for both peer dependency scenarios.
- [x] 4.6 Implement failure output: each export with its flattened compiler message, followed by guidance that names `accepted.json` and the deprecation policy and says not to regenerate the baseline in a pull request. Verify with a snapshot-style test of the output.
- [x] 4.7 Verify `pnpm exec turbo run lint typecheck test --filter @abinest/api-baseline` passes.

## 5. SDK wiring and first baselines

- [x] 5.1 In both SDKs:
  - add `@abinest/api-baseline` as a devDependency with `pnpm add -D`;
  - add the `api:baseline` and `api:check` scripts;
  - make ESLint ignore `api-baseline/**` and `.api-check/**`.

  Add `packages/plugin-sdk-*/api-baseline/` and `.api-check/` to `.prettierignore` (a `**/api-baseline/` pattern would also ignore `packages/api-baseline`) and `.api-check/` to `.gitignore`. Verify `pnpm format:check` and `pnpm exec turbo run lint` pass. Verify that a clean `pnpm install` before any build links `abinest-api-baseline` into each SDK's `node_modules/.bin`.
- [x] 5.2 Add the `api:check` (`dependsOn: ["build", "^build"]`) and `api:baseline` (same dependencies, `cache: false`) tasks to `turbo.json`, following the installed Turborepo docs. Verify `pnpm exec turbo run api:check --dry` lists both SDKs.
- [x] 5.3 Generate both baselines from `0.2.0`:
  1. Create a scratch worktree at tag `0.2.0`.
  2. Install and run `pnpm packages:build` in it.
  3. Run `api:baseline --from <scratch>/packages/<sdk>` for each SDK.
  4. Remove the worktree.

  Verify both `api-baseline/` directories exist, the server copy holds `deps/@abinest/contracts`, and `npm pack --dry-run` of each SDK lists no `api-baseline` file.
- [x] 5.4 Run `api:check` on the unchanged SDKs. Verify that both pass with empty accepted lists.

## 6. SDK type changes

- [x] 6.1 Convert the signature styles in both SDKs (`src/types.ts`, `src/plugin-i18n.ts`), in interfaces and in type aliases:
  - functions the host provides become property signatures;
  - `start`, `stop`, both `handle` members, `authorize`, `setup` and `onActivate` are method signatures, each with an `eslint-disable-next-line` and its reason.

  Enable `@typescript-eslint/method-signature-style: ["error", "property"]` in both SDK ESLint configs. Verify SDK lint passes and `api:check` passes with empty accepted lists.
- [x] 6.2 Run `pnpm typecheck` across the monorepo and fix any parameter mismatch in `apps/api`, `apps/panel` or `packages/cli` that the stricter variance surfaces. Verify `pnpm typecheck` and `pnpm exec turbo run test` pass.
- [x] 6.3 Add an SDK test that implements `PluginDefinition` and `PanelPluginDefinition` with method shorthand. Verify it compiles.

## 7. Release and CI

- [x] 7.1 Change the root `changeset:version` script to `changeset version && turbo run api:baseline --filter="@abinest/plugin-sdk-*"`. Without the filter, turbo also builds `apps/api` and `apps/panel`. Add `packages/api-baseline/CHANGELOG.md` to the candidates in `scripts/extract-changelog.mjs`, so its notes reach the GitHub Release. Update `RELEASING.md`: step 3 says the baselines are regenerated in the version commit and the accepted lists emptied, and step 6 says not to merge changes to the SDKs or `@abinest/contracts` between the version commit and the tag. Verify by running `turbo run api:baseline` on a scratch copy of the branch and checking that both baselines are rewritten and both accepted lists are empty, then discard the scratch copy.
- [ ] 7.2 Add a `pnpm exec turbo run api:check --filter="@abinest/plugin-sdk-*"` step to the Build job in `.github/workflows/ci.yml` after the build step. Verify the workflow file parses and the step runs on the pull request.

## 8. Integration checks

- [x] 8.1 Run `pnpm exec turbo run lint`, `pnpm typecheck`, `pnpm exec turbo run test`, `pnpm exec turbo run build` and `pnpm exec turbo run api:check`. Verify all pass.
- [x] 8.2 Make each acceptance criterion of #147 fail or pass as expected on a scratch branch, then discard it:
  - remove an SDK export;
  - remove a field of `PluginReqCtx`;
  - remove a field of the `PluginUser` schema;
  - remove an optional field of `PluginRoute`;
  - add an optional field;
  - add a member to `PluginAppCtx`;
  - add a slot id to `PANEL_SLOT_IDS`;
  - change the `vue` peer range.

  Against the `0.2.0` baseline, a new required field in `PluginRoute` passes. Regenerate the baselines on the scratch branch and verify that it then fails.

## 9. Documentation

- [x] 9.1 Run the `check-docs-impact` skill. At minimum, add `@abinest/api-baseline` to the package table in `abinest/docs` `reference/packages.md`. Verify the docs pull request or issue is linked from this change's pull request.

## 10. Issue updates

- [x] 10.1 Draft and show the user the updated body of #147:
  - the signature style rule replaces the "Known limit", effective from the `0.3.0` baseline;
  - the remaining limit: a parameter removed from a function and an optional field removed from an inline type pass;
  - the `@abinest/api-baseline` package and commands;
  - `accepted.json`;
  - the literal and tuple membership rule, and the check for removed optional fields;
  - the first baseline produced with `--from`.

  Edit the issue only after the user approves.
- [x] 10.2 Draft and show the user the updated body of #148:
  - it reuses `abinest-api-baseline check` and drops deprecated declarations allowed by the floor from the in-memory baseline;
  - a removal cannot be cleared through `accepted.json`.

  Edit the issue only after the user approves.
- [x] 10.3 Draft and show the user the updated body of #154:
  - replace "API report" with the baseline and `api:check`;
  - the check runs on every pull request, not on a release pull request;
  - the skill flags running `api:baseline` outside a release and clearing a removal through `accepted.json`;
  - the skill covers what the check misses (removed parameters) and the signature style of new members;
  - add `packages/api-baseline` to the skill's paths.

  Edit the issue only after the user approves.

## 11. Changeset

- [x] 11.1 Add a changeset in `.changeset/` covering:
  - the new `@abinest/api-baseline` package;
  - the changed signature style of the SDK declarations.

  Verify `pnpm changeset status` lists it.

## 12. Pull request

- [ ] 12.1 Commit the remaining work, push the branch, and open a pull request against `main`
