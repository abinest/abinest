# Proposal

## Why

Starting a plugin today means copying `abinest/hello-plugin` and renaming its id by hand in about six places: `plugin.json`, `package.json`, the Prisma `schemas` list, every `@@schema` attribute, the migration SQL, and the factory names. A wrong schema name only shows up when the host starts the plugin. `hello-plugin` is a sample, so a copy also brings code and files that a new plugin does not need. Plugin authors need a short, reliable path from an empty folder to a plugin that builds, packs and releases.

## What Changes

- New `abinest create <id>` command in `@abinest/cli`. It validates the id against the manifest id rules. It asks for a persona name, whether the plugin needs storage, and whether to set up OpenSpec. It downloads the plugin template from GitHub and renders a new plugin folder.
- The rendered plugin always has one session route, one slash command and one panel slot component (`ui: true`). Storage (Prisma schema, migration, client factory, dependencies and scripts) is included only when the author asks for it.
- After rendering, the command runs `pnpm install` in the new folder. When the author chose OpenSpec, it runs `openspec init` there. Neither failure undoes the rendered files.
- New repository `abinest/plugin-template`. It is a minimal plugin that builds and tests on its own, with id `plugin-template`, schema `p_plugin_template` and storage on. A root `template.json` declares the tokens the CLI replaces and the files, dependencies and scripts that belong to the optional storage feature. It ships the release tooling from `hello-plugin` plus a CI workflow for pull requests.
- `ABINEST_USAGE` gains the `create` form.
- Docs in `abinest/docs` are updated: `reference/cli.md` (new command), `plugins/quickstart.md` (start from `abinest create`) and `plugins/overview.md` (template repository).

No breaking changes. Existing commands (`build`, `watch`, `pack`, `migrate`) keep their behaviour.

## Capabilities

### New Capabilities
- `plugin-scaffold`: creating a new plugin project. This covers the `abinest create` command, its prompts, id validation and target folder rules, how the template is fetched and rendered (tokens, optional features), the post-render steps, and the contract the `abinest/plugin-template` repository must meet so the CLI can render it.

### Modified Capabilities
<!-- None: build, watch, pack and migrate requirements in `plugins` are unchanged. -->

## Impact

- **Code**: `packages/cli/src/cli.ts` (dispatcher and usage), new `packages/cli/src/create.ts` and `packages/cli/src/template-render.ts`, new tests under `packages/cli/test/`. It reuses `PLUGIN_ID_PATTERN` from `@abinest/contracts` and the existing `tar` dependency.
- **Dependencies**: `@clack/prompts` is added as a runtime dependency of `@abinest/cli` for the prompts and progress spinners. It is small and its only dependencies are `picocolors` and `sisteransi`.
- **Network**: `abinest create` downloads `https://codeload.github.com/abinest/plugin-template/tar.gz/<ref>`. While the repository is private the download needs a GitHub token with read access to its contents, taken from `GITHUB_TOKEN`, `GH_TOKEN` or `NODE_AUTH_TOKEN`; without one it is anonymous. The default ref is `main`, and `--ref` overrides it.
- **External tools**: `pnpm` must be on `PATH`. `npx` is needed only when the author chooses OpenSpec. Installing `@abinest/*` packages still needs `NODE_AUTH_TOKEN` for GitHub Packages.
- **Other repositories**: `abinest/plugin-template` gets its first content. `abinest/docs` pages listed above. `abinest/hello-plugin` is unchanged and stays the reference sample.
- **Release**: a changeset bumps `@abinest/cli` (minor).
- **Database**: none. The core schema is not touched. The storage variant of a generated plugin carries its own migration in its own `p_<id>` schema, as every plugin already does.
