# Proposal

## Why

The API will download plugin archives from a publish destination and install them itself, without running `npm install`. Today a plugin can only run from a monorepo checkout. `abinest build` leaves every npm import external, so `dist/index.js` resolves `zod`, `@prisma/client`, `@prisma/adapter-pg` and `@abinest/plugin-sdk-server` from the plugin's own `node_modules`. Nothing produces a single file that can be shipped. A self-contained bundle and a `pack` command are the first step toward plugin distribution.

## What Changes

- `abinest build` and `abinest watch` bundle every dependency of the server entry into `dist/index.js`. Only Node.js built-in modules stay external. CommonJS dependencies keep working inside the ESM bundle. The external source map is still emitted, and the output is not minified. **BREAKING** for plugin authors who relied on externals resolving from `node_modules` at runtime. The only plugin today is first-party `hello`, which keeps working.
- New command `abinest pack [--out <dir>]`. It first runs the same build as `abinest build`, then writes `<id>-<version>.tgz`. The archive holds the manifest, the built `dist` files, and, when `storage` is true, `prisma.config.ts`, `prisma/schema.prisma` and `prisma/migrations/**`. Without `--out` the archive goes to `out/` under the plugin root.
- The archive is deterministic: fixed metadata and sorted entries, so the same inputs produce the same bytes on any OS. `pack` writes a `<id>-<version>.tgz.sha256` file next to the archive and prints the digest.
- The CLI usage text lists `pack`. `@abinest/cli` exports the pack function next to `buildPlugin`.

### Non-goals (follow-up changes)

- **Who applies plugin migrations.** The archive only carries the migration files. Today the plugin applies them in `start` through `runPrismaMigration`, which spawns the `prisma` CLI from `PATH`. That CLI depends on a platform-specific native schema engine, and `prisma.config.ts` imports `prisma/config`. Neither resolves from a dependency-free archive. The proposed direction is that the host applies migrations before `start`, using its own Prisma CLI. This is decided in the API download/install change.
- Turning on source maps in the plugin worker (`--enable-source-maps`). The archive carries the `.map` file, and the API change makes stack traces use it.
- Downloading, verifying, extracting and installing archives in the API. Publish destination, archive signing, and host API compatibility checks.
- Deciding the plugin version source of truth. `plugin.json` and `package.json` versions can differ. `pack` names the archive from `plugin.json`.

## Capabilities

### New Capabilities

- `plugin-archive`: The `abinest pack` command and the plugin archive it produces: required build output, archive contents and layout, determinism, checksum file, and output location.

### Modified Capabilities

- `plugins`: Adds the requirement that `abinest build` bundles the server entry together with its dependencies and keeps only Node.js built-ins external. `abinest watch` already follows the same rules as `build`.

## Impact

- **Code:** `packages/cli` (`build.ts` esbuild options, new pack module, `cli.ts` command routing and usage, `index.ts` exports, tests). `plugins/hello/.gitignore` and root `.gitignore` gain `*.tgz` and `*.tgz.sha256`.
- **Dependencies:** `@abinest/cli` gains `tar` as a runtime dependency (added with pnpm).
- **Plugin output:** `plugins/hello/dist/index.js` grows from a small file to about 6 MB, mostly the Prisma query compiler wasm. The API host and worker loading code are unchanged.
- **Release:** `@abinest/cli` is a published package, so this change needs a changeset.
- **Database:** none.
