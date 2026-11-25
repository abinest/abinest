# Design

## Context

See proposal.md (Why). Current state that shapes the approach:

- `packages/cli/src/build.ts` bundles the server entry with esbuild and `packages: "external"`. Hello's `dist/index.js` therefore still imports `@abinest/plugin-sdk-server`, `@prisma/adapter-pg`, `@prisma/client/runtime/client`, and `zod/mini` at runtime. The comment there notes that bundling the Prisma CommonJS runtime into ESM used to turn `require("node:path")` into a throw.
- The API worker loads `dist/index.js` with a dynamic `import()` (`apps/api/src/plugins/worker/plugin-worker.entry.ts`). The host passes only `{ pluginId, version, root, entry, db }` through `workerData`. It provides no modules, so a bundle has to resolve everything itself.
- The panel build (`panel-build.ts`) already bundles all dependencies except `vue` and `naive-ui`, which the host provides. After this change the server side follows the same model, with nothing provided by the host.
- During exploration, a spike bundled hello with no externals. The result was about 6.0 MB raw and 1.8 MB gzipped, with only `node:*` imports left. It loaded from a directory with no `node_modules` above it, and a Prisma query got as far as the TCP connect step. Minify saved about 2% gzipped. The source map is about 7.9 MB raw and 2.2 MB gzipped.

## Goals / Non-Goals

**Goals:**
- A `dist/index.js` that runs from any directory with no package resolution.
- An archive whose bytes depend only on file contents, so its SHA-256 is a stable identity for a plugin build.
- A `pack` that always archives the current sources: it runs the normal build first, so there is no stale-`dist` mistake.

**Non-Goals:**
- Making the Prisma migration toolchain work from the archive (see proposal Non-goals). `prisma.config.ts` is shipped as-is, and its `prisma/config` import is the installer's concern.
- Extracting, verifying, or installing archives. No `unpack` command.
- Signing archives, or embedding a file manifest or a checksum inside the archive.

## Decisions

### D1. Bundle everything; keep only Node.js built-ins external

Drop `packages: "external"` and `PLUGIN_BUNDLE_EXTERNALS`. With `platform: "node"`, esbuild already treats `node:*` and bare built-in names as external. Everything else is inlined, including `@abinest/plugin-sdk-server`. It is stateless (zod-validated helpers and constants), and the real host contract is the worker RPC that lives in the API.

Add a JS banner that defines CommonJS globals for inlined CommonJS code:

```js
import { createRequire as __abinestCreateRequire } from "node:module";
import { fileURLToPath as __abinestFileURLToPath } from "node:url";
import { dirname as __abinestDirname } from "node:path";
const require = __abinestCreateRequire(import.meta.url);
const __filename = __abinestFileURLToPath(import.meta.url);
const __dirname = __abinestDirname(__filename);
```

The import aliases are prefixed so they cannot collide with bundled symbols. A spike confirmed that hello's bundle declares no top-level `require`, `__filename`, or `__dirname` of its own. Keep `sourcemap: "external"`. Do not minify.

Alternatives considered:
- *Vendor `node_modules` into the archive*: rejected. pnpm symlinks and hoisting make the layout fragile, native binaries tie the archive to one OS, and ESM ignores `NODE_PATH`. The host would need a loader hook because `/plugins` is not under the API's `node_modules`.
- *Host-provided shared modules (SDK, Prisma runtime)*: rejected for now. It needs a resolve hook in the worker and couples the plugin's Prisma generator version to the host's runtime. Bundling avoids both.
- *Minify*: rejected. It saves about 2% gzipped (most of the size is base64 wasm) and costs readable stack traces.

A plugin that imports a native addon (`.node`) fails the build through esbuild's missing-loader error. That is the intended signal, because the archive cannot carry platform binaries. Optional requires that esbuild cannot resolve inside `try` blocks, such as `pg-native`, stay as runtime `require` calls and fail only if that code path runs.

`watch` shares `esbuildOptions`, so it gets the same bundle with no extra work.

### D2. `pack` builds, then collects an explicit file list

`packPlugin` loads the manifest, runs `buildPlugin` (including `prisma generate` and the panel build when `ui` is true), and only then collects files. The builder is injectable so unit tests can pack fixtures without compiling. A build failure aborts before anything is written.

`pack` never walks the plugin root generically. It builds the list from the manifest:

| Condition | Entries |
|---|---|
| always | `plugin.json`, `dist/index.js` (required), `dist/index.js.map` (if present) |
| `ui === true` | `dist/ui.js` (required), `dist/ui.css` (if present) |
| `storage === true` | `prisma.config.ts` (required), `prisma/schema.prisma` (required), files under `prisma/migrations/` (recursive, skipping names that start with `.`) |

Each candidate is `lstat`-ed. A symbolic link or a non-regular file is an error and does not get followed. The list is sorted by path with a plain code-unit comparison before archiving, so readdir order does not matter. Manifest validation reuses `loadPluginManifest`, split out of `preparePluginRoot`. The required-file checks stay as a guard, for example against a build that wrote no `dist/ui.js`.

Alternative considered: a `files` allowlist with glob support, like npm. Rejected because the archive layout is a host contract, not something each author configures.

### D3. Deterministic archive with `tar`

Add `tar` (node-tar v7, the library npm itself uses) to `@abinest/cli` dependencies. Create the archive with:

- `gzip: true`, `portable: true`. This drops uid, gid, uname, gname, atime, ctime, dev, ino, and nlink, and makes the gzip header OS-neutral. A spike confirmed OS byte `255` and mtime `0`. Plain `zlib.gzip` writes OS byte `19` on macOS and `3` on Linux, which would break cross-OS digests.
- `mtime: new Date("1985-10-26T08:15:00.000Z")`, the same constant npm uses, so every entry carries a fixed timestamp.
- `noDirRecurse: true`, `follow: false`, and the explicit sorted list from D2, which yields no directory entries.
- `onWriteEntry` sets each entry's mode to `0o644`. A spike showed that `portable` only clears group and other write bits, so a `0600` file and a `0664` file still produced different digests. After normalization they were identical.

The archive is written to a temporary file in the output directory and renamed over `<id>-<version>.tgz`. A failed pack therefore never leaves a truncated archive under the final name. The SHA-256 is computed from the final bytes. `<name>.tgz.sha256` is then written as `<hex>  <name>.tgz\n`, the `sha256sum` format.

Alternative considered: a hand-written USTAR writer with no dependency. It would be about 60 lines with full control, but it duplicates a well-tested library for no gain.

### D4. CLI surface

- `runAbinest` routes `pack`. `--out <dir>` is optional, and a missing value prints usage and exits 1. The output directory defaults to `<plugin root>/out` and is created with `mkdir -p` only after the build and the file checks succeed. `runAbinest` passes its Prisma runner through so `pack` builds exactly like `build`.
- `ABINEST_USAGE` becomes `usage: abinest build|watch|pack [--out <dir>]|migrate --create-only --name <name>`.
- Errors the user can fix (manifest, missing Prisma files, symlink) throw `PluginBuildError`, so the CLI logs a message without a stack trace, the same as `build`.
- On success it logs `packed <path>` with `{ pluginId, sha256, bytes }` through the existing bundler logger.
- `index.ts` exports `packPlugin(pluginRoot, { outDir? }, log?)`, which returns `{ file, sha256, bytes }`.

`plugins/hello/package.json` gets `"pack": "abinest pack"`, run as `pnpm run pack`. Plain `pnpm pack` is a pnpm built-in and does not run it. No Turborepo task is added.

### Flow

```mermaid
flowchart TD
  A["abinest pack [--out dir]"] --> B["read and parse plugin.json<br/>(manifest schema, id = folder)"]
  B -->|invalid| X1["PluginBuildError, exit 1, nothing written"]
  B --> B2["buildPlugin<br/>(prisma generate, dist/index.js, dist/ui.js)"]
  B2 -->|fails| X1
  B2 --> C["collect file list from manifest<br/>(D2 table)"]
  C --> D{"required files present,<br/>all regular files?"}
  D -->|no| X2["PluginBuildError: missing prisma file / symlink"]
  D -->|yes| E["sort paths"]
  E --> F["tar.c portable, fixed mtime, mode 0644, gzip<br/>to outDir/.id-version.tgz.tmp<br/>(outDir defaults to plugin-root/out)"]
  F --> G["rename to outDir/id-version.tgz"]
  G --> H["sha256 of final bytes"]
  H --> I["write id-version.tgz.sha256"]
  I --> J["log packed path, sha256, bytes; exit 0"]
```

## Risks / Trade-offs

- [The bundle grows to about 6 MB, and watch rebuilds re-emit the Prisma wasm] → esbuild incremental rebuilds stay fast. The API file watcher already debounces reloads by 300 ms. Accepted for dev/prod parity.
- [Each plugin carries its own copy of zod, Prisma runtime, and SDK, so memory per worker goes up] → Workers already isolate module graphs, so nothing was shared before either. Watch `PLUGIN_*` memory limits when more plugins exist.
- [A bundled dependency relies on files next to its own `package.json` at runtime (assets, `.wasm` read from disk)] → It breaks after bundling. Hello's Prisma client embeds its wasm as base64, so it is unaffected. The spec scenario "Bundle loads without node_modules" is the regression guard. Document the limitation for plugin authors.
- [`onWriteEntry` mutating the entry's stat depends on node-tar internals] → Pin `tar` to a caret range on v7. A determinism test (pack twice with different modes and mtimes, then compare digests) catches regressions on upgrade.
- [`prisma.config.ts` in the archive cannot resolve `prisma/config` without `node_modules`] → Known and accepted. The installer change decides how migrations run (proposed: the host applies them). Pack only carries the file.
- [Archives could be committed] → Add `out/` plus `*.tgz` and `*.tgz.sha256` to the root `.gitignore` and `plugins/hello/.gitignore`.

## Migration Plan

- Rebuild hello after upgrading the CLI. The old externalized `dist/index.js` keeps working inside the monorepo, so there is no forced cutover.
- Add a changeset for `@abinest/cli` (minor: new `pack` command and changed bundle output).
- Rollback: revert the CLI version. Archives already produced are self-contained files and are unaffected.
