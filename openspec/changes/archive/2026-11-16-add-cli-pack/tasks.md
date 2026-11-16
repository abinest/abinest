# Tasks

## 1. Self-contained server bundle

- [x] 1.1 In `packages/cli/src/build.ts`, remove `packages: "external"` and `PLUGIN_BUNDLE_EXTERNALS`, and add the CommonJS-globals banner from design D1 (`require`, `__filename`, `__dirname` with prefixed import aliases). Keep `sourcemap: "external"` and no minify. Replace the obsolete Prisma-externals comment with one line explaining the banner. Verify with `pnpm --filter @abinest/cli build`.
- [x] 1.2 Update `packages/cli/src/build.spec.ts`. Replace "externalizes the plugin SDK and Prisma adapter packages" and the nested `@prisma/client` runtime test with tests for: (a) a fixture importing a bare npm package and `@abinest/plugin-sdk-server`, where the only imports left in `dist/index.js` are Node built-ins; (b) a fixture importing CommonJS code that calls `require("node:path")` and reads `__dirname`, where the bundle copied alone into an empty temp dir imports and runs; (c) `dist/index.js.map` exists and the bundle ends with a `sourceMappingURL` comment. Add a `watchPlugin` assertion that the first watch build also has only built-in imports. Verify with `pnpm --filter @abinest/cli test`.
- [x] 1.3 Rebuild hello (`pnpm --filter @abinest/plugin-hello build`). Verify that `plugins/hello/dist/index.js` has only `node:*` / built-in import specifiers, that importing it from a copy in an empty temp dir yields a default export with `start`, and that hello's own tests and the API plugin tests still pass (`pnpm exec turbo run test --filter=@abinest/plugin-hello --filter=@abinest/api`).

## 2. Pack command

- [x] 2.1 Add `tar` to `@abinest/cli` dependencies with `pnpm --filter @abinest/cli add tar@^7`. Verify that `packages/cli/package.json` lists it and that `pnpm install --frozen-lockfile` succeeds.
- [x] 2.2 Split manifest loading out of `preparePluginRoot` in `build.ts` into a side-effect-free helper (parse with `pluginManifestSchema`, check id equals folder name, throw `PluginBuildError`). `build`/`watch` keep calling `mkdir dist` themselves. Verify the existing folder-mismatch tests in `build.spec.ts` still pass.
- [x] 2.3 Create `packages/cli/src/pack.ts` with `packPlugin(pluginRoot, { outDir? }, log?, build?)` returning `{ file, sha256, bytes }`. It loads the manifest, runs the injectable builder (default: `buildPlugin`), then collects files per design D2: manifest-driven list, required-file checks that throw `PluginBuildError`, `lstat` rejection of symlinks and non-regular files, hidden-file skip under `prisma/migrations/`, and sorted paths. Verify with the unit tests in 2.5.
- [x] 2.4 In `pack.ts`, write the archive per design D3: `tar.c` with `gzip`, `portable`, fixed mtime `1985-10-26T08:15:00.000Z`, `noDirRecurse`, `follow: false`, and `onWriteEntry` setting mode `0o644`. Write to a temp file in the output directory, then rename to `<id>-<version>.tgz`. Hash the final bytes and write `<id>-<version>.tgz.sha256` as `<hex>  <name>\n`. Default `outDir` is `<plugin root>/out`; create it recursively only after the build and file checks succeed. Verify with the unit tests in 2.5.
- [x] 2.5 Add `packages/cli/src/pack.spec.ts` with temp-dir fixtures covering the `plugin-archive` scenarios:
  - server-only exact entry list
  - `ui` true includes `ui.js`/`ui.css`; `ui` omitted excludes a stale `ui.js`
  - `storage` true includes `prisma.config.ts`, `schema.prisma` and migration files; missing schema or config fails; `storage` false excludes Prisma files
  - `src/`, `node_modules/`, `package.json` and dotfiles are excluded
  - symlinked `dist/index.js` fails
  - the builder runs before files are collected, and a failing builder aborts with no `out/` created
  - a missing `dist/index.js` after the builder fails with no `.tgz` written
  - id/folder mismatch fails
  - entries have no prefix, no directory entries, mode `644`, and the fixed mtime
  - two packs after changing mtimes and modes give equal digests
  - gzip header OS byte is `255`
  - `.sha256` content matches a recomputed digest in `sha256sum` format
  - re-pack overwrites
  - default output goes to `out/`; an explicit `outDir` is created when missing

  Verify with `pnpm --filter @abinest/cli test`.
- [x] 2.6 Route `pack` in `packages/cli/src/cli.ts`: parse `--out <dir>` (a missing value prints usage and returns 1), resolve it against `cwd`, call `packPlugin` with a builder that reuses the injected Prisma runner, and log `packed <path>` with `pluginId`, `sha256` and `bytes`. Update `ABINEST_USAGE` to `usage: abinest build|watch|pack [--out <dir>]|migrate --create-only --name <name>`. Export `packPlugin` from `src/index.ts`. Extend `cli.spec.ts` for: pack builds and archives an unbuilt plugin (exit 0, archive in `out/` by default and in `--out` when given), a build failure exits 1 with no archive, `--out` without a value exits 1 with usage, and an unknown command prints usage that includes `pack`. Verify with `pnpm --filter @abinest/cli test`.
- [x] 2.7 Add `out/`, `*.tgz` and `*.tgz.sha256` to the root `.gitignore` and `plugins/hello/.gitignore`. Verify that `git status` stays clean after running `abinest pack` in hello.
- [x] 2.8 Add `"pack": "abinest pack"` to `plugins/hello/package.json` scripts. Verify `pnpm run pack` writes `out/hello-0.0.1.tgz`.

## 3. Documentation and release

- [x] 3.1 Document `abinest pack` in `README.md` under the plugin-author install section: command, `--out`, the archive contents table, the `.sha256` file, and that `pack` runs the build itself and writes to `out/` by default. Note that server bundles now inline all dependencies and that native addons are not supported. Verify the documented command runs as written in hello.
- [x] 3.2 Add a dated entry to the `ARCHITECTURE.md` decision log: self-contained plugin server bundle (only built-ins external, CJS banner), deterministic `abinest pack` archive with a sibling `.sha256`, and the deferred items (host-applied migrations, worker source maps, install/download). Verify the entry is present.
- [x] 3.3 Add a changeset for `@abinest/cli` (minor) describing the `pack` command and the changed bundle output. Verify the file exists under `.changeset/`.

## 4. Integration check

- [x] 4.1 In `plugins/hello`, run `abinest build` then `abinest pack`. Check that `tar -tzf out/hello-0.0.1.tgz` lists exactly `dist/index.js`, `dist/index.js.map`, `dist/ui.css`, `dist/ui.js`, `plugin.json`, `prisma.config.ts`, `prisma/migrations/20261112140510_add_hello_calls/migration.sql`, `prisma/migrations/migration_lock.toml`, and `prisma/schema.prisma`; that `sha256sum -c hello-0.0.1.tgz.sha256` from `out/` passes; and that a second `abinest pack` produces the same digest.
- [ ] 4.2 Run package lint, typecheck, and tests for the touched packages: `pnpm exec turbo run lint typecheck test build --filter=@abinest/cli --filter=@abinest/plugin-hello --filter=@abinest/api`. All tasks must pass.

## Workflow follow-up

- Follow-up change (API plugin install): the host downloads the archive, verifies the `.sha256`, extracts safely, applies `prisma/migrations` before `start` (proposed: host-run `prisma migrate deploy`, replacing the plugin-side `runPrismaMigration`), and enables `--enable-source-maps` in the plugin worker.
- Follow-up: decide the version source of truth (`plugin.json` vs `package.json`), the publish destination, archive signing, and host API compatibility.
