# Tasks

## 1. CLI

- [x] 1.1 Remove `generatePrismaIfPresent` and the `run` parameter from `buildPlugin` and `watchPlugin` in `packages/cli/src/build.ts`; keep `PrismaCliRunner`, `runPrismaCli` and `createOnlyMigration` for `migrate`; verify `pnpm --filter @abinest/cli typecheck` passes
- [x] 1.2 In `packages/cli/src/cli.ts`, stop passing the runner to `buildPlugin`, `watchPlugin` and the `packPlugin` build callback; keep it for `migrate`; verify `pnpm --filter @abinest/cli typecheck` passes
- [x] 1.3 In `build.spec.ts`, delete the `generatePrismaIfPresent` tests and add tests that `buildPlugin` and `watchPlugin` in a plugin root with `prisma/schema.prisma` start no Prisma process and still write `dist/index.js`; verify `pnpm --filter @abinest/cli test` passes
- [x] 1.4 Add a `pack.spec.ts` or `cli` test that `runAbinest("pack")` with a schema present never calls the injected runner; verify `pnpm --filter @abinest/cli test` passes

## 2. Docs and release

- [x] 2.1 Update `README.md` and `ARCHITECTURE.md` plugin build sections: the author runs `prisma generate` before `abinest build/watch/pack`; verify no remaining text says the CLI generates the client
- [x] 2.2 Add a changeset for `@abinest/cli` (minor) marking the removal of the generate step as breaking; verify `.changeset/*.md` names the package and a bump type

## Workflow follow-up

- Archive the change after review; `plugins` is updated from the delta.
