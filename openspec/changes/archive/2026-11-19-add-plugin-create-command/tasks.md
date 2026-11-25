# Tasks

Paths under `plugin-template/` refer to the sibling repository `abinest/plugins/plugin-template` (GitHub `abinest/plugin-template`). All other paths are in this repository.

## 1. Template repository: base plugin

- [x] 1.1 Copy the tooling from `hello-plugin` into `plugin-template/`: `.changeset/`, `.github/workflows/release.yml`, `scripts/release.mjs`, `scripts/sync-plugin-version.mjs`, `.npmrc`, `prettier.config.mjs`, `.prettierignore`, `eslint.config.mjs`, `tsconfig.json`, `tsconfig.ui.json`, `prisma.config.ts` and `LICENSE`. Do not copy `.pnpmfile.cjs`, `.impeccable/`, `.claude/`, `openspec/` or `CHANGELOG.md` entries. Verify with `git -C plugin-template status` that none of the excluded paths are present.
- [x] 1.2 Write `plugin.json` (id `plugin-template`, version `0.1.0`, engines `^0.1.0`, persona `Plugin Template`, `storage: true`, `ui: true`), `package.json` (name `plugin-template`, private, the hello scripts plus `typecheck` covering specs), a title-only `CHANGELOG.md`, and `.gitignore` with storage entries in region markers. Verify `pnpm install` succeeds with `NODE_AUTH_TOKEN` set.
- [x] 1.3 Add `prisma/schema.prisma` (schema `p_plugin_template`, model `PluginTemplateEntry`), a first migration created with `pnpm exec abinest migrate --create-only --name init`, and `src/db.ts` (`createPluginTemplatePrisma`). Verify that `pnpm run db:generate` succeeds and that the migration SQL references only `p_plugin_template`.
- [x] 1.4 Write `src/contract.ts`, `src/plugin.ts` (`createPluginTemplatePlugin`: session `GET /ping` returning `{ userId }`, `/plugin-template` command that replies as the persona) and `src/index.ts`. Put every storage use (Prisma start and stop, storing an entry in the command) in `// #region storage` blocks, so that removing them leaves code that compiles. Verify with `pnpm typecheck`.
- [x] 1.5 Write `src/ui.ts` and `src/PluginTemplateButton.vue` (a `room.header.actions` button that calls `/ping` and shows the result). Verify with `pnpm typecheck` and `pnpm lint`.
- [x] 1.6 Write `src/plugin.spec.ts` covering the route and the command, with storage mocks in region blocks, and add `tsconfig.spec.json` so specs are typechecked. Verify that `pnpm test` and `pnpm typecheck` pass.
- [x] 1.7 Add region markers for storage in `eslint.config.mjs`, `prettier.config.mjs` and `.prettierignore`. Verify that `pnpm lint` passes.
- [x] 1.8 Write `template.json` (formatVersion 1, tokens, templateOnly, rename, storage feature as in design D3), `README.plugin.md` (the plugin README with the storage section in markers, commands, setup, release, and local `.pnpmfile.cjs` linking) and `README.md` (about the template, `abinest create` usage, manual fallback, warning not to tag or add the `abinest-plugin` topic). Verify that `template.json` parses and that every path it lists exists.
- [x] 1.9 Add `.github/workflows/ci.yml` (on pull request and push to `main`: install, db:generate, lint, typecheck, test, build, pack; db:generate in a storage region, and the same region around the db:generate step of `release.yml`). Verify locally that `pnpm lint && pnpm typecheck && pnpm test && pnpm run db:generate && pnpm build && pnpm run pack` all pass and produce `out/plugin-template-0.1.0.tgz`.

## 2. CLI: template render

- [x] 2.1 Add a zod schema for `template.json` in `packages/cli/src/template-render.ts`: accept `formatVersion` 1, allow unknown keys, and reject other versions with the "update @abinest/cli or pass an older --ref" message. Verify with unit tests in `packages/cli/test/template-render.spec.ts` (missing file, invalid JSON, `formatVersion` 2).
- [x] 2.2 Implement token derivation (schema, Pascal, camel, persona default) and longest-first replacement in text-file contents and path segments, skipping files that are not UTF-8 or contain a NUL byte. Verify with unit tests: `poll-plugin` gives `p_poll_plugin`, `PollPlugin`, `pollPlugin` and `Poll Plugin`; a binary fixture is unchanged; a renamed path works.
- [x] 2.3 Implement region markers (`//`, `#`, `--`, `<!-- -->`, `/* */`): remove blocks when a feature is off, unwrap them when it is on, and fail on unbalanced or nested markers, and collapse the double blank line a removed block would leave. Verify with unit tests for each comment style and for both error cases.
- [x] 2.4 Implement the feature-off edits from `template.json`: delete `paths`, remove `dependencies` and `devDependencies`, and replace or delete `scripts` in `package.json`. Then apply `templateOnly` deletion, then `rename`, then the manifest fields (`plugin.json` id, version `0.1.0`, persona, `ui: true`, `storage`; `package.json` name and version). Export `renderTemplate(sourceDir, outDir, answers)` from `packages/cli/src/index.ts`. Verify with a fixture test that renders storage on and storage off and asserts the spec scenarios (no tokens, no markers, no prisma files or deps when off, `template.json` gone, manifest fields set).

## 3. CLI: `abinest create` command

- [x] 3.1 Add `@clack/prompts` to `@abinest/cli` with `pnpm --filter @abinest/cli add @clack/prompts`, and write `packages/cli/src/ui.ts`: the `ui` interface (`intro`, `text`, `confirm`, `spinner`, `outro`, `isCancel`) and its clack adapter. Verify with `pnpm exec turbo run typecheck --filter @abinest/cli`.
- [x] 3.2 Implement `packages/cli/src/create.ts`: argument parsing (`<id>` or `.`, `--dir`, `--ref`; `.` takes the id from the folder name and rejects `--dir`), id validation with `PLUGIN_ID_PATTERN` and length 1 to 64, the target folder check (missing, empty, or only `.git`), moving the result into an existing target without replacing it, the TTY check, and the prompts through the injected `ui` (persona text with default, storage confirm, OpenSpec confirm, cancel handling). Verify with tests in `packages/cli/test/create.spec.ts` for an invalid id, a missing id (usage), a non-empty target, `--dir` without a value, `create .` (valid and invalid folder name, with `.git`, with `--dir`), a target with only `.git`, non-TTY input, default answers, and a cancel at each prompt (exit 1, no fetch called).
- [x] 3.3 Implement the download, wrapped in a `ui.spinner`, through an injected `fetchTemplate` (real one: `fetch` codeload `abinest/plugin-template/tar.gz/<ref>` with an optional bearer token from `GITHUB_TOKEN`, `GH_TOKEN` or `NODE_AUTH_TOKEN`, and `tar` extract with `strip: 1`) into a sibling temp folder, render, rename to target, and clean up on failure. Verify with tests: the token is sent only when set and never appears in output, a refused download says whether a token was sent, a fetch error and a render error leave no target folder, and success moves the output and removes the temp folder.
- [x] 3.4 Implement the post-steps through an injected `spawn`, with the spinner stopped first: `pnpm install`, then `pnpm exec prettier --write .`, then `npx -y @fission-ai/openspec@latest init` only when chosen. A failure gives a warning and exit 0. Then print the next steps through `ui.outro` (`db:generate` only with storage). Run `pnpm exec prettier --write .` after a successful install (skip it and warn when the install failed). Verify with tests asserting the spawn calls, that the spinner stopped before the first spawn, the warnings, the exit code and the printed steps.
- [x] 3.5 Wire `create` into `runAbinest` and `bin.ts`, and add `create <id|.> [--dir <path>] [--ref <ref>]` to `ABINEST_USAGE`. Update `packages/cli/test/cli.spec.ts` for the new usage line. Verify with `pnpm exec turbo run lint typecheck test build --filter @abinest/cli`.
- [x] 3.6 Add a changeset that bumps `@abinest/cli` minor and describes `abinest create`. Verify the file exists under `.changeset/`.

## 4. Integration

- [x] 4.1 Run the built CLI against the local template: render `demo-plugin` with storage on and with storage off through `renderTemplate` from `packages/cli/dist/index.js` into temp folders. In each, run `pnpm install`, `pnpm exec prettier --write .`, (`pnpm run db:generate` when storage is on), `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build` and `pnpm run pack`, and check with `grep -r` that no template token or region marker remains.
- [x] 4.2 After `plugin-template` is pushed to `main` and is public, run `node packages/cli/dist/bin.js create demo-plugin` interactively once, and verify that it downloads, renders, installs and prints next steps.
- [x] 4.3 After `@abinest/cli` with `renderTemplate` is released, add `plugin-template/scripts/check-variants.mjs` and its CI step (render both variants, then install, typecheck, test and build). Verify that the CI run on `plugin-template` is green.

## 5. Docs

- [x] 5.1 Update `abinest/docs`: `reference/cli.md` (the `abinest create` section, its usage line, options, prompts and exit behaviour), `plugins/quickstart.md` (start with `pnpm dlx @abinest/cli create <id>` and keep hello-plugin as the reference sample) and `plugins/overview.md` (mention `abinest/plugin-template`). Verify by running `pnpm build` in the docs repository.

## Workflow follow-up

- Create `poll-plugin` with `abinest create poll-plugin` as a separate piece of work.
- Archive the change after review.
