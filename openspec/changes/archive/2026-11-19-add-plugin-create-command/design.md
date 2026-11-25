# Design

## Context

See proposal.md, section Why, for the motivation. Constraints that shape the approach:

- `@abinest/cli` (`packages/cli`) already dispatches `build|watch|pack|migrate` in `src/cli.ts` through `runAbinest(command, cwd, stderr, log, args, run)`. Tests in `packages/cli/test/*.spec.ts` call `runAbinest` directly with injected collaborators.
- The CLI already depends on `tar` and `@abinest/contracts`. `PLUGIN_ID_PATTERN` lives in `packages/contracts/src/plugins/manifest.schema.ts`.
- The API registers a slash command only if its name matches `PLUGIN_ID_PATTERN` (`apps/api/src/plugins/plugin-command-registry.ts`). A command named after the plugin id is therefore always valid.
- `abinest/hello-plugin` is the existing sample. The template copies its tooling: release and version-sync scripts, `release.yml` calling `abinest/gh-actions`, changesets, ESLint, Prettier, the two tsconfigs, `prisma.config.ts` and `.npmrc`.
- `abinest/plugin-template` is a repository in the `abinest` org that is not readable anonymously: `codeload.github.com` answers 404 for it and for `hello-plugin`. `poll-plugin` is not part of this change.

## Goals / Non-Goals

**Goals:**
- One template repository that is itself a working plugin and stays green in CI.
- A render step that is a pure function of (template files, answers), so it can be unit-tested without network or prompts.
- A guided terminal experience (framed prompts, a spinner for slow steps, clean Ctrl+C) with one small new dependency, `@clack/prompts`.

**Non-Goals:**
- Non-interactive flags such as `--yes` or `--storage`, and template features other than storage.
- `git init` or a first commit in the new folder.
- Pinning the template ref to the CLI version. `main` is the default and `--ref` the escape hatch.
- Changing `hello-plugin`, including its spec typing drift.
- Creating `poll-plugin`.

## Decisions

### D1. Download the template tarball from GitHub
`create` fetches `https://codeload.github.com/abinest/plugin-template/tar.gz/<ref>` with the global `fetch` and extracts it with `tar` (`strip: 1`).
- *Why:* the repository is the single source of truth. It is CI-tested as a real plugin and can be improved without a CLI release.
- *Alternative:* bundle the template inside `@abinest/cli`. This works offline, but then the repository becomes a mirror that can drift, and every template fix needs a CLI release.

#### D1a. Token for the download
`fetchTemplateFromGitHub` takes an optional token. `createRealIo` reads it from `GITHUB_TOKEN`, then `GH_TOKEN`, then `NODE_AUTH_TOKEN` (the variable the docs already use for GitHub Packages) and sends `Authorization: Bearer <token>`. `fetch` drops that header on a cross-origin redirect, so it is not forwarded beyond the first host.
- *Why not make it a flag:* a token on the command line ends up in shell history. Environment variables are already how the rest of the toolchain gets it.
- A token that only has `read:packages` cannot read repository contents. A fine-grained token needs Contents: read on `abinest/plugin-template`, a classic token needs `repo`. The error message and the docs say so.
- The token is never logged, and error messages only say whether one was sent.

### D2. Real values as tokens, no `{{placeholders}}`
The template uses the id `plugin-template`, so its other names are `p_plugin_template`, `PluginTemplate`, `pluginTemplate` and the persona `Plugin Template`. These literal strings are the tokens.
- *Why:* the template builds, typechecks and tests as is, so CI covers exactly what authors get.
- Tokens are replaced longest first, in file contents and in path segments. Only text files are touched: a file is skipped if it is not valid UTF-8 or contains a NUL byte.
- Derived forms for id `poll-plugin`: schema `p_poll_plugin`, Pascal `PollPlugin`, camel `pollPlugin`. The persona defaults to `Poll Plugin`.

### D3. `template.json` declares the contract
```json
{
  "formatVersion": 1,
  "tokens": {
    "id": "plugin-template",
    "schema": "p_plugin_template",
    "pascal": "PluginTemplate",
    "camel": "pluginTemplate",
    "persona": "Plugin Template"
  },
  "templateOnly": ["template.json", "README.md", "scripts/check-variants.mjs"],
  "rename": { "README.plugin.md": "README.md" },
  "features": {
    "storage": {
      "paths": ["prisma", "prisma.config.ts", "src/db.ts"],
      "dependencies": ["@prisma/adapter-pg", "@prisma/client", "pg"],
      "devDependencies": ["prisma", "prettier-plugin-prisma"],
      "scripts": { "db:generate": null, "typecheck": "tsc --noEmit -p tsconfig.json && vue-tsc --noEmit -p tsconfig.ui.json", "test": "node --test --experimental-strip-types \"src/**/*.spec.ts\"" }
    }
  }
}
```
- `scripts` maps a name to its replacement value when the feature is off. `null` deletes the script.
- `templateOnly` paths are deleted. They are applied before `rename`, so the template's own README is replaced by the plugin README.
- The CLI validates this file with a zod schema. An unknown `formatVersion` fails with "update @abinest/cli or pass an older --ref".
- *Why JSON fields instead of markers in `package.json`:* JSON has no comments, and structural edits keep the file valid. `package.json` is the only file edited through `template.json`. Every other file, including `prettier.config.mjs`, uses region markers (D4).
- `templateOnly` also lists `scripts/check-variants.mjs` (D8).

### D4. Line-based region markers for code
A marker is a line whose trimmed text is a comment containing `#region storage` or `#endregion storage`, in any of the comment styles `//`, `#`, `--`, `<!-- -->` and `/* */`. With storage off, everything from the start marker to the end marker is removed, markers included. With storage on, only the two marker lines are removed. Unbalanced or nested markers fail the render. A removed block that would leave two blank lines in a row leaves one, and a block that ends a file leaves a single final newline, so the output stays Prettier-clean.
- The persona name is rendered into code and JSON, so it is validated first: 1 to 120 characters, with no quotes, backticks, backslashes, `$` or control characters.
- Files that use markers: `src/plugin.ts`, `src/index.ts`, `src/plugin.spec.ts`, `prettier.config.mjs`, `eslint.config.mjs` (ignores for `src/generated/**` and `prisma.config.ts`), `.gitignore` (`src/generated`), `.prettierignore` (`**/generated/`), and `README.plugin.md` (storage section).
- The storage-off source must still typecheck. The template is written so that the storage code is additive: a `create<Pascal>Plugin(deps)` factory with an optional storage dependency, used only inside marked blocks.

### D5. Render into a sibling temp folder, then rename
`create` makes `<parent>/.<basename>.abinest-<random>` next to the target, extracts and renders there, then renames it to the target with `fs.rename`. When the target is an existing empty directory, it is removed just before the rename. On any failure the temp folder is removed.
- *Why sibling:* `rename` across devices (for example `os.tmpdir()` on another volume) fails with `EXDEV`. A sibling is on the same file system.

### D5a. Creating in the current folder
`create .` takes the id from `basename(cwd)` and targets `cwd`. A target that exists is accepted when it is empty or holds only `.git`, because the usual flow is to clone an empty repository and create the plugin in it.
- Moving the result in: when the target does not exist, the rendered folder is renamed onto it, as before. When it exists, the rendered entries are moved into it one by one, so the target folder itself, and its `.git`, are never replaced or deleted.
- The sibling temp folder (D5) then sits next to the working directory, so its parent must be writable.
- The rendered tree has no `.git` entry (render skips it), so the move never collides with the existing one.

### D6. Injected collaborators for tests
`runCreate(args, cwd, io)` takes `io = { ui, fetchTemplate, spawn, stdout, stderr, isTTY }`. `ui` is a small interface owned by the CLI: `intro`, `text`, `confirm`, `spinner`, `outro` and `isCancel`. `bin.ts` wires in the real implementations: an adapter over `@clack/prompts`, `fetch` with `tar`, and `child_process.spawn`. Tests pass fakes and a local fixture template folder, so no test touches the network or a TTY.
- *Why `@clack/prompts`:* it gives text with a placeholder and default, a confirm, and a spinner, and it reports Ctrl+C as a cancel symbol. All this costs two tiny dependencies. `inquirer` is much heavier for three questions. `prompts` is barely maintained. Plain `node:readline/promises` would work, but it has no spinner or cancel handling.
- *Why an adapter:* `create.ts` never imports clack directly. Replacing the prompt library later only touches the adapter.
- Cancel (Ctrl+C or Escape at any prompt) calls `cancel("Cancelled")` and exits `1` before anything is downloaded.
- A spinner wraps "Downloading template" and "Rendering". It is stopped before any `spawn` with `stdio: "inherit"` (D7), so pnpm's and OpenSpec's output and prompts are never drawn over it.
- `runAbinest` gains the `create` branch and forwards `args`. Commands that need a plugin root keep their current behaviour.
- `packages/cli/src/index.ts` also exports `renderTemplate(sourceDir, outDir, answers)`, the pure render step without download, prompts or post-steps. The template repository uses it to check both variants (D8).

### D7. Post-steps
- `pnpm install` runs with `stdio: "inherit"` in the target.
- When OpenSpec is chosen, `npx -y @fission-ai/openspec@latest init` runs with `stdio: "inherit"`, so its own tool-selection prompt reaches the author.
- After a successful install, `pnpm exec prettier --write .` runs in the target. Marker comments inside multi-line imports, parameter lists and call arguments are valid in the template but leave lines that Prettier joins once the markers are gone, so a rendered plugin would otherwise fail `pnpm lint` on a fresh create. Prettier is a devDependency of the template, which is why this step follows the install. If the install fails the step is skipped and the warning names the command.
- A non-zero exit or a spawn error prints `warning: <command> failed; run it in <target>` and continues. The overall exit code stays `0` (spec: Create installs dependencies...).
- *Why not ship OpenSpec files in the template:* the generated skills and commands are tied to the OpenSpec version and the chosen AI tools, so copies would go stale.

### D8. Template repository layout
```
plugin-template/
  .changeset/ (config.json, README.md)
  .github/workflows/ci.yml        db:generate (storage), lint, typecheck, test, build, pack, check-variants
  scripts/check-variants.mjs      template-only: renderTemplate x {storage on, off} + install/typecheck/test
  .github/workflows/release.yml   copied from hello-plugin; its db:generate step is a storage region
  prisma/schema.prisma            schema p_plugin_template, model PluginTemplateEntry
  prisma/migrations/<ts>_init/migration.sql, migration_lock.toml
  scripts/release.mjs, scripts/sync-plugin-version.mjs
  src/plugin.ts      createPluginTemplatePlugin: GET /ping (session), /plugin-template command
  src/index.ts       default export wiring
  src/db.ts          createPluginTemplatePrisma (storage)
  src/contract.ts    zod/mini wire schema shared with the panel
  src/ui.ts + src/PluginTemplateButton.vue   room.header.actions
  src/plugin.spec.ts route + command tests, mock storage in marked blocks
  tsconfig.json, tsconfig.ui.json, tsconfig.spec.json (specs are typechecked)
  eslint.config.mjs, prettier.config.mjs, .prettierignore, .npmrc, .gitignore
  plugin.json, package.json (name plugin-template, private), pnpm-lock.yaml
  CHANGELOG.md (title only), LICENSE (Apache-2.0)
  README.md          about the template itself (template-only)
  README.plugin.md   becomes the plugin README
  template.json
```
- With storage on, `/ping` returns `{ userId }`, and the command stores an entry and replies as the persona. With storage off, the command only replies. The panel button calls `/ping` and shows the result, so it does not depend on storage.
- `.pnpmfile.cjs` is not committed. `README.plugin.md` documents how to create it for local monorepo linking.
- The repository must not get the `abinest-plugin` topic, so its release workflow can never put `plugin-template` into the registry.

```mermaid
flowchart TD
  A[abinest create id] --> B{id valid?}
  B -- no --> X[exit 1]
  B -- yes --> C{target missing or empty?}
  C -- no --> X
  C -- yes --> D{stdin is TTY?}
  D -- no --> X
  D -- yes --> E[prompt persona, storage, openspec]
  E --> F[fetch codeload tarball at ref]
  F -- error --> X
  F --> G[extract to sibling temp dir]
  G --> H[read + validate template.json]
  H -- invalid --> Y[remove temp dir, exit 1]
  H --> I[apply feature off: delete paths, edit package.json]
  I --> J[strip or unwrap region markers]
  J --> K[replace tokens in contents and paths]
  K --> L[set plugin.json / package.json fields, delete templateOnly, renames]
  L -- error --> Y
  L --> M[rename temp dir to target]
  M --> N[spawn pnpm install]
  N --> O{openspec chosen?}
  O -- yes --> P[spawn npx openspec init]
  O -- no --> Q[print next steps, exit 0]
  P --> Q
```

## Risks / Trade-offs

- [Network required, and GitHub can rate-limit codeload] → A clear error names the ref. Authors behind a proxy can download the tarball and use the plugin-template repository manually (README fallback).
- [`main` can move ahead of a published CLI and change `template.json`] → `formatVersion` guards incompatible changes. Compatible additions to `template.json` must be ignored by older CLIs, so the schema is not strict about unknown keys.
- [Token collisions: a token string appears where it should not be replaced] → The token values are distinctive. A CLI test renders the real template fixture and greps the output for every token.
- [Storage-off output may stop compiling after a template edit] → Template CI runs `scripts/check-variants.mjs`. It imports `renderTemplate` from the installed `@abinest/cli`, renders both variants and runs install, typecheck, test and build on each. That step needs a released CLI that has `renderTemplate`, so it is added after the CLI release. The CLI's own tests render both variants from a fixture.
- [Stale `pnpm-lock.yaml` when storage is off and `pnpm install` fails] → The warning tells the author to run `pnpm install`. Generated CI uses `--frozen-lockfile` and would catch it before release.
- [`pnpm install` needs `NODE_AUTH_TOKEN` for GitHub Packages] → It is a warning, not a failure. The next-steps output links to the Packages docs.
- [The template repository's own `release.yml` could release `plugin-template`] → No `abinest-plugin` topic. README.md (template-only) says not to tag it.

## Migration Plan

1. Push `abinest/plugin-template` to `main`. Authors with access set a token; making the repository public later needs no change, because the request is then simply anonymous.
2. Release `@abinest/cli` with a minor changeset. Older CLIs simply do not have `create`.
3. Update the docs pages after the CLI release.

Rollback: revert the CLI release. The template repository has no consumers other than `create` and manual copies.

## Open Questions

- Should a later version offer a `--ref` default tied to the CLI version (for example tag `cli-v0.2`)? This is deferrable. It only changes the default value, not the contract.
