## 1. Host

- [x] 1.1 Change the prefix and `PLUGIN_SCHEMA_PATTERN` in `apps/api/src/plugins/plugin-schema.ts` to `p_`
- [x] 1.2 Update `plugin-schema.spec.ts` expectations (`p_hello`, `p_my_bot`)

## 2. Fixtures

- [x] 2.1 Replace `plugin_hello` with `p_hello` in `plugin-host.test.ts`, `worker/plugin-worker.protocol.spec.ts`, and `packages/plugin-sdk-server/src/run-prisma-migration.spec.ts`

## 3. Verify

- [x] 3.1 Run `pnpm exec turbo run lint typecheck test` and confirm no `plugin_` schema references remain (`plugin_installs` is unrelated)
