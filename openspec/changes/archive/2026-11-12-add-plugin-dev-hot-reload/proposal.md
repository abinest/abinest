# Proposal

## Why

The plugin host imports `dist/index.js` once and keeps it in the ESM cache; `@abinest/cli` knows only a one-shot `abinest build`. When a developer saves the source, neither does dist refresh nor does the running process see the new handle. For local DX, when you step outside the first-party root with `PLUGINS_DIR`, Nest watch does not see that folder either.

## What Changes

- `@abinest/cli` adds the `abinest watch` command: `src/index.ts` → ESM `dist/index.js` (the same esbuild contract as the existing `abinest build`).
- On every `start`, `PluginHost` discards the `loaded` cache and re-imports `dist/index.js` with a query-string cache-bust. Disable/enable also picks up the current dist.
- With `NODE_ENV=development`, the host watches changes to `dist/index.js` of the enabled plugins under `PLUGINS_DIR`; when it changes, it recycles that plugin with `stop` + `start` without killing the process. Production and test do not watch.
- `PLUGINS_DIR` already exists; this change documents it as a local development escape hatch (the parent directory, not the plugin root). There is no new env.
- The `plugins/hello` `dev` script becomes `abinest watch`. Hello is not added to the root `pnpm dev` filter.

Out of scope: Nest `--watch` / `watchAssets`, symlink discovery, upserting a new folder at runtime, an admin panel UI, publish/registry, sandbox, a UI SDK.

The database does not change.

## Capabilities

### New Capabilities

- None.

### Modified Capabilities

- `plugins`: In development an in-process recycle when dist changes; `start` reloads the entry on disk every time; `abinest watch` produces dist. The `PLUGINS_DIR` override replaces the first-party root.

## Impact

- `packages/cli`: `abinest watch`, bin usage, unit test.
- `packages/plugin-sdk-server`: host reload / cache-bust import, development file watch, unit test.
- `apps/api`: wire the host watch in development; a `PLUGINS_DIR` `.env.example` note. No HTTP, Prisma, contracts.
- `plugins/hello`: the `dev` script.
- No panel, Bruno or Nest CLI watch graph. design.md shows the host recycle flow with Mermaid.
