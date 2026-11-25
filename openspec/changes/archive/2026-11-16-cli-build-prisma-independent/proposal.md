# Proposal

## Why

`abinest build` and `abinest watch` (and `abinest pack`, which builds) run `prisma generate` whenever `prisma/schema.prisma` exists. That ties the bundler to the Prisma CLI: it must be resolvable on `PATH`, and a generate failure blocks a build that only needs esbuild. Generating the Prisma client is the plugin author's responsibility; the bundler should only bundle.

## What Changes

- **BREAKING**: `abinest build`, `abinest watch` and `abinest pack` no longer run `prisma generate`. A plugin whose sources import generated Prisma client code must run `prisma generate` itself before building.
- Remove `generatePrismaIfPresent` and the Prisma runner parameter from `buildPlugin`, `watchPlugin` and the `pack` build callback.
- `abinest watch` does not react to `prisma/schema.prisma` changes and prints no Prisma hint.
- `abinest migrate --create-only` is unchanged and keeps using the Prisma CLI.
- Docs state that the plugin author runs `prisma generate` (for example in the plugin's `build` and `dev` scripts).

## Capabilities

### New Capabilities

None.

### Modified Capabilities
- `plugins`: the bundler commands (`build`, `watch`, `pack`) are independent of Prisma and never invoke the Prisma CLI.

## Impact

- `packages/cli/src/build.ts`, `cli.ts`, `build.spec.ts`: remove generate step and tests, add a test that build/watch never call the runner.
- `README.md`, `ARCHITECTURE.md`: document the author-owned generate step.
- Add a changeset: `@abinest/cli` minor.
- Plugin repositories (for example `hello-plugin`) adapt their own `build` and `dev` scripts in their own repository and OpenSpec workflow; that work is not part of this change.
- No change to the API, the panel, the archive format or the host.
