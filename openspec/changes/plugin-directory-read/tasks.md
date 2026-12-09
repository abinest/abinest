# Tasks

## 1. Branch

- [x] 1.1 Create git branch `feat/plugin-directory-read` from the latest `origin/main` and verify `git status` shows it as the current branch

## 2. Contracts

- [x] 2.1 Add `pluginUserSchema`, `pluginMemberSchema`, `pluginProjectSchema` and `pluginRoomSchema` with their inferred types to `packages/contracts/src/plugins/plugin-host-reads.schema.ts`, and verify with a spec in `packages/contracts/test/plugins/` that each parses the shapes from the `plugin-host-reads` scenarios and rejects an extra field
- [x] 2.2 Add the input schemas to the same file: `ids` as an array of 1 to 100 non-empty strings, a search query trimmed to 2 to 120 characters, a non-empty id, and a page input `{ cursor?, limit? }` whose `limit` is an integer from `MIN_PAGE_LIMIT` to `MAX_PAGE_LIMIT` defaulting to 50, plus a page result schema built with `createCursorPageSchema`. Verify in the same spec that 0 and 101 ids, a 1-character trimmed query, `limit` 0 and 101 fail, and that an omitted `limit` becomes 50. Run `pnpm --filter @abinest/contracts build` and its tests

## 3. Server SDK and worker bridge

- [ ] 3.1 Add `users: { get; search }`, `projects: { get; members }` and `rooms.get` / `rooms.participants` to `PluginAppCtx`, export the result types (type-only from contracts) from the SDK index, and add `projectId: string | null` to `PluginReqRoom`. Doc comments state that lookups read plugin-wide, that `PRIVATE` rooms are unreachable, and that ids should come from `req.room` or the plugin's own data. Verify that the `@abinest/plugin-sdk-server` typecheck and tests pass
- [ ] 3.2 Add `lookupUsers`, `searchUsers`, `getProject`, `listProjectMembers`, `getRoom` and `listRoomParticipants` to `HostFns` in `plugin-worker.protocol.ts`, and map the SDK methods to them in `createCtx` in `plugin-worker.entry.ts`. Verify with a worker protocol or entry test that each SDK call reaches its host function with the same arguments
- [ ] 3.3 Add `PluginLookupGateway` (a port with `configure` and the six functions) to `PluginHostModule`, and bind it in `PluginHost.createHostFns` through `plainRejection`. Verify with `apps/api/test/plugins/plugin-lookup-gateway.spec.ts` that an unconfigured gateway rejects and a configured one forwards each call

## 4. Lookup service

- [ ] 4.1 Extract the people search exact-id and name-or-email query into a shared function with an optional excluded id, and have `PeopleService.search` call it. Verify that `apps/api/test/people/people.service.spec.ts` and `people.http.spec.ts` still pass unchanged
- [ ] 4.2 Create the `src/plugin-lookups/` module with `PluginLookupsService` and a mapper to the contracts plugin shapes. Implement `lookupUsers` (one `findMany`, distinct ids, input order), `searchUsers` (the shared function without an exclusion) and `getProject` using the Prisma Client. Verify with `apps/api/test/plugin-lookups/plugin-lookups.service.spec.ts` covering every scenario of "User result shape", "Plugin resolves users by id", "Plugin searches users" and "Plugin reads a project", including `VALIDATION_FAILED` for invalid input
- [ ] 4.3 Add the keyset cursor encode/decode helper (`base64url` of `{ t, id }`) and `listProjectMembers` ordered by membership `createdAt` then `id` with `take: limit + 1` and `buildCursorPage`, rejecting a missing project with `PROJECT_NOT_FOUND` thrown without `detail`. Verify in the same spec the "Plugin lists project members" and "Member lists are cursor pages" scenarios, a malformed cursor, and that a member removed between two pages neither repeats nor drops another member
- [ ] 4.4 Implement `getRoom` and `listRoomParticipants`. Load the room once. Treat `PRIVATE`, missing and hidden `PLUGIN` rooms (`isPluginRoomVisible`) as `null` or `ROOM_NOT_FOUND`. Query `roomParticipant` with `leftAt: null` for `GROUP`, and the project membership query without `role` for workspace kinds. Verify in the same spec every scenario of "Plugin reads a room", "Lookups do not reach private rooms or hidden plugin rooms" and "Room participants are the people who can see the room", including that a participant who leaves between two pages does not drop another participant
- [ ] 4.5 Import the module in `PluginsModule` and configure `PluginLookupGateway` in `PluginsService` next to the other gateways. Verify in `plugins.service.spec.ts` that the gateway forwards to the service

## 5. Scoped route room

- [ ] 5.1 Set `projectId` from `room.workspace?.projectId ?? null` in `admit` in `plugin-route-access.ts`. Verify in `apps/api/test/plugins/plugin-route-access.spec.ts` the modified "Room scope authorizes the target room" scenarios, including `projectId` `null` for a `GROUP` room and an embed route in a `CHAT` room carrying its project id

## 6. Host integration

- [ ] 6.1 Add a fixture plugin to `plugin-host.test.ts` that calls each lookup from a route `handle`. Check that `users.get` resolves, `rooms.get` of a `PRIVATE` room resolves `null`, `rooms.participants` of it rejects with message `ROOM_NOT_FOUND`, and a lookup emits no realtime event. Verify with `pnpm --filter @abinest/api test:plugin-host`

## 7. Verification

- [ ] 7.1 Run `pnpm exec turbo run lint typecheck test build --filter=@abinest/contracts --filter=@abinest/plugin-sdk-server --filter=@abinest/api` and confirm that every task passes

## 8. Docs

- [ ] 8.1 Update `abinest/docs`: add `plugins/server/host-reads.md` (the six lookups, result shapes, page limits, keyset cursors, the `PRIVATE` and hidden plugin room rules, plugin-wide reads including email, and the rule to take ids from `req.room` or the plugin's own data), add `projectId` to `req.room` on the scoped routes page, and link the new page from the plugin docs sidebar and `plugins/overview.md`. Verify that the docs site builds

## 9. Changeset

- [ ] 9.1 Add `.changeset/plugin-host-reads.md` with minor bumps for `@abinest/contracts`, `@abinest/api` and `@abinest/plugin-sdk-server`, describing the `users`, `projects` and `rooms` lookups and `req.room.projectId`. Verify that `pnpm changeset status` lists those packages

## 10. Pull request

- [ ] 10.1 Commit the remaining work, push the branch, and open a pull request against `main`
