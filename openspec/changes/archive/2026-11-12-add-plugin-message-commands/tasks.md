# Tasks

## 1. Schema

- [x] 1.1 Add Prisma `UserRole.BOT`. Add `PluginInstall.personaUserId` optional unique FK to `User.id` with `onDelete: Restrict` and the reverse `User` relation as required in `specs/plugins/spec.md`. Do not add catalog columns or a backfill. Verify `schema.prisma` matches that spec.
- [x] 1.2 Produce the database change only through `pnpm --filter @abinest/api db:create-migration -- --name add_plugin_persona` and regenerate the client. Do not hand-edit SQL, apply the migration, or backfill. Verify the new migration folder exists, SQL is generated-only with no data DML, and the client exposes `personaUserId` and `BOT`.

## 2. Plugin SDK

- [x] 2.1 Extend `pluginManifestSchema` with optional strict `persona: { name }` (trimmed 1–120). Keep `id` + `version` required. Verify unit tests accept `{ id, version }`, accept `{ id, version, persona: { name: "Hello" } }`, and reject extra root fields, `persona: true`, extra persona keys, and empty name.
- [x] 2.2 Add a command registry on the host: `name` matches plugin-id pattern, global unique `name`, register only while `start` allows it, `stop` removes that plugin's commands. Duplicate `name` fails `start` and clears that plugin's routes and commands. Verify unit tests for valid register, duplicate across plugins, invalid names, register after stop, and `stop` dropping the command.
- [x] 2.3 Add AppCtx `commands.register` and `messages.send({ roomId, body })`. Host constructor (or setter) takes a JSON-shaped send callback `{ pluginId, roomId, body }`. Missing callback or thrown send must not crash `start`. Verify unit tests: `send` forwards pluginId; a plugin without register still starts; `definePlugin` still rejects extra keys.

## 3. Hello plugin

- [x] 3.1 Set hello `plugin.json` to include `"persona": { "name": "Hello" }`. Keep session `GET /ping`. Register command `hello` and `messages.send` a non-empty body to `cmd.roomId`. Verify `abinest build` (or the current hello build script) emits `dist/index.js` whose default export `start` registers ping and `hello`.

## 4. Persona, auth, admin, seed

- [x] 4.1 In plugin reconcile, after a valid upsert, if the manifest has `persona` and `personaUserId` is null, create the `BOT` user and set the FK in one Prisma Client transaction (`email` `{pluginId}@bot.example.com`, argon2 of random bytes, `emailVerified` true). If the FK exists, update only `name`. Failed create skips `start` and leaves the API up. Disable must not delete the user. Verify tests: first boot creates hello persona; second boot reuses the id and updates name; no-persona plugin creates no user; disable keeps the user.
- [x] 4.2 Reject `BOT` login with `401` `AUTH_INVALID_CREDENTIALS` and reject a `sid` whose user is `BOT` in session authenticate. Register must still create `USER`. Verify auth tests: hello persona email cannot log in; a forged BOT session is `401`; register still yields `USER`.
- [x] 4.3 Admin list `findMany` excludes `role: BOT`. Get of a BOT id is `404` `USER_NOT_FOUND`. Update body `role: "BOT"` stays `422` via existing `userRoleSchema`. Last-admin query remains `ADMIN` only. Verify users tests cover list omit, get 404, and invalid role parse.
- [x] 4.4 System admin seed counts `role in [USER, ADMIN]` instead of all rows. Verify seed tests: empty table still bootstraps; only-BOT table still bootstraps; existing ADMIN still skips; missing credentials with only BOT fails startup.

## 5. Message send and command dispatch

- [x] 5.1 Export `MessagesService` from `MessagesModule`. Import `MessagesModule` from `PluginsModule`. Inject send as `createForPlugin` into the host. `createForPlugin` persists a persona-authored `CHAT`/`GROUP` message without `loadVisibleRoom`, using Prisma Client sequence/mentions/`emitAfterCommit`. Verify tests: send in chat creates a message and `message.created`; missing persona, `PRIVATE`, and archived chat persist nothing.
- [x] 5.2 Add `setCommandDispatch` on `MessagesService`. After `emitAfterCommit` on create, fire-and-forget dispatch. Dispatch skips `BOT` authors, non-`CHAT`/`GROUP`, unmatched bodies, and unknown names; otherwise calls only the owning handle. Handle/send throw must not fail the caller create. Verify tests: member `/hello` in chat returns the member message and later creates the hello persona message; `/shrug` does not dispatch; private `/hello` does not dispatch; BOT `/hello` does not dispatch; throwing handle still returns `201` for the member.

## 6. Touched-package checks

- [x] 6.1 Confirm no `$queryRaw` / `$executeRaw` was added for this change. Verify persona, seed, and message writes use Prisma Client query APIs.
- [x] 6.2 Run lint, typecheck, tests, and builds for `@abinest/plugin-sdk-server`, `@abinest/plugin-hello`, `@abinest/contracts` if touched, and `@abinest/api`. Verify they pass for this change.

## Workflow follow-up

- Archive `add-plugin-server-sdk` (and `add-plugin-dev-hot-reload` if still open) so `openspec/specs/plugins` exists before this change is archived.
- Archive this change after the project's review requirements are satisfied.
- Verify the archived result.
