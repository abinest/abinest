# Tasks

## 1. CLI

- [x] 1.1 Remove the folder/id comparison and the unused `basename` import from `loadPluginManifest` in `packages/cli/src/build.ts`; verify `pnpm --filter @abinest/cli typecheck` passes
- [x] 1.2 Replace the two "does not write a bundle when folder and id mismatch" tests in `build.spec.ts` (`buildPlugin` and `watchPlugin`) with tests that expect a plugin in a differently named folder to build `dist/index.js`; verify `pnpm --filter @abinest/cli test` passes
- [x] 1.3 Replace "fails when the folder name differs from the manifest id" in `pack.spec.ts` with a test that packs from folder `hello-copy` and expects `hello-0.0.1.tgz` in the output; keep the missing/invalid manifest tests; verify `pnpm --filter @abinest/cli test` passes
- [x] 1.4 Add a changeset for `@abinest/cli` describing the removed check; verify `.changeset/*.md` names the package and a bump type

## Workflow follow-up

- Archive the change after review; `plugin-archive` is updated from the delta.
