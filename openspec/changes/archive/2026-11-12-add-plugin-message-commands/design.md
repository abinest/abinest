# Design: add-plugin-message-commands

## Context

See proposal.md for motivation. Requirement text lives in the delta specs.

`PluginHost` loads first-party `/plugins` in-process and exposes AppCtx `log` / `routes.register` only. `plugin.json` is strict `id` + `version`. `PluginInstall` has no user FK. `UserRole` is `USER` | `ADMIN`. `MessagesService.create` persists then `emitAfterCommit` (`message.created` + unread). `messageAuthorSelect` has no `role`. `PluginsModule` does not import `MessagesModule`; `MessagesService` is not exported. `SystemAdminSeed` uses `user.count()`. Login verifies argon2 for any matching email. Admin list has no `role not BOT` clause. Contracts `userRoleSchema` stays `USER` | `ADMIN`.

Prisma Client only. No new HTTP routes.

## Goals / Non-Goals

**Goals:**

- Inject command registry and `messages.send` into AppCtx without plugins importing Nest/Prisma.
- Wire dispatch after chat/group commit without a module import cycle.
- Persona User as a real `Message.author` so list, search, and realtime stay unchanged.

**Non-Goals:**

- Composer slash picker, panel chrome, new Bruno folders.
- `forwardRef` between `MessagesModule` and `PluginsModule`.
- Changing `messageAuthorSchema` to expose `role`.

## Decisions

### Implementation overview

```mermaid
flowchart TD
  Boot[API bootstrap] --> Seed[system-admin seed]
  Seed --> Scan[scan PLUGINS_DIR]
  Scan --> Upsert[pluginInstall upsert]
  Upsert --> Persona{"manifest.persona and personaUserId null?"}
  Persona -->|yes| User["tx: create BOT user + set personaUserId"]
  Persona -->|no sync name| Name[update persona name]
  User --> Start{"enabled and dist exists?"}
  Name --> Start
  Start -->|yes| AppCtx["start AppCtx routes + commands + messages.send"]
  Start -->|no| Idle[leave stopped]
```

```mermaid
sequenceDiagram
  participant Member
  participant Api as MessagesService
  participant Db
  participant Rt as RealtimePublisher
  participant Host as PluginHost
  participant Hello

  Member->>Api: POST /rooms/:id/messages body /hello
  Api->>Db: create member message
  Db-->>Api: committed
  Api->>Rt: message.created member
  Api-->>Member: 201 member message
  Api->>Host: dispatch after commit
  Host->>Host: author not BOT, kind CHAT/GROUP, lookup hello
  Host->>Hello: handle cmd
  Hello->>Host: messages.send roomId body
  Host->>Api: createForPlugin personaUserId
  Api->>Db: create BOT message
  Api->>Rt: message.created bot
```

### Command registry on the host, send injected from Nest

Keep `@abinest/plugin-sdk-server` Nest-free. Add `PluginCommandRegistry` (global unique `name`, same `allowRegister` window as routes). `stop` already clears routes; it MUST also `commands.removeAll(pluginId)`.

`PluginHost` constructor gains an optional `send` callback of JSON-shaped `{ pluginId, roomId, body }`. `PluginsService` sets it from `MessagesService.createForPlugin` after construction. AppCtx:

- `commands.register({ name, handle })`
- `messages.send({ roomId, body })` → callback; host fills `pluginId`

Handle receives `{ name, args, roomId, messageId, userId }`. `args` is the trimmed remainder after the first whitespace; empty string when absent.

Rejected alternatives: plugins import `MessagesService`; child-process RPC (out of current host model).

### Dispatch hook without a module cycle

`MessagesModule` exports `MessagesService`. `PluginsModule` imports `MessagesModule` (one direction). `MessagesService` does not import `PluginsModule`.

Add `setCommandDispatch(handler)` on `MessagesService`. `PluginsService.onModuleInit` after reconcile assigns a function that calls `host.dispatchCommand`. `create` / `createChat` path, after `emitAfterCommit`, invokes `void handler(...).catch(log)` and still returns the member message.

Dispatch loads `User.role` for `authorId` (author DTO has no role). Skip when `BOT`, when kind is not `CHAT`/`GROUP`, when body does not match `^/([a-z][a-z0-9]*(?:-[a-z0-9]+)*)(?:\s+(.*))?$` (trimmed, no leading `/` doubling), or when the name is unregistered. File-only empty body never matches.

Rejected alternatives: Nest `EventEmitter` (not in stack); `MessagesModule` importing `PluginsModule` (cycle once send needs `MessagesService`).

### Privileged plugin write

`createForPlugin(pluginId, roomId, body)` in `MessagesService`:

- Resolve `pluginInstall.personaUserId`; throw if null.
- Load room by id; require `CHAT` or `GROUP` and `archivedAt` null.
- Reuse allocate-sequence, mention parse against room participants, persist, `emitAfterCommit`.
- Do not call `loadVisibleRoom` (persona has no membership).
- Command dispatch sees `BOT` and returns.

Same mention rules as members: invalid mention tokens fail that send, not the original `/hello`.

### Persona user

Email `{pluginId}@bot.example.com` (passes contracts `z.email()`, unique). `passwordHash` = argon2 of `randomBytes(32)`. `emailVerified` true. Name from manifest; reconcile updates name only.

`PluginInstall.personaUserId` unique optional FK, `onDelete: Restrict`, so deleting the bot while messages exist is refused. Disable does not delete the user.

Failed persona transaction: log, skip `start`, API stays up.

### BOT stays off the session and admin surfaces

Login: if `user.role === "BOT"`, throw `AUTH_INVALID_CREDENTIALS` (same as unknown email; skip a distinguishing verify). `SessionService.authenticate` loads role and rejects `BOT` as invalid session. `userRoleSchema` / `AuthUser` / admin update filter stay `USER` | `ADMIN`. Admin `findMany` adds `role: { not: "BOT" }`; get of a BOT id is `USER_NOT_FOUND`. Seed `count` uses `where: { role: { in: ["USER", "ADMIN"] } }`. Role hierarchy unchanged (BOT never becomes `AuthUser`).

### Hello

`plugin.json` adds `"persona": { "name": "Hello" }`. `start` keeps `/ping` and registers `hello` whose handle `messages.send`s a short body to `cmd.roomId`.

## Risks / Trade-offs

- **[Risk]** Persona email collides with a human `hello@bot.example.com`. → Mitigation: unique email; create fails; skip `start`; log.
- **[Risk]** Fire-and-forget handle work after `201` can still block the event loop. → Mitigation: first-party only; errors logged; same in-process trade-off as HTTP plugin handlers.
- **[Risk]** Privileged send into any `CHAT`/`GROUP` the plugin names. → Mitigation: first-party plugins; no `PRIVATE`/`ANNOUNCEMENT`; persona cannot log in.
- **[Trade-off]** Bot face in the stream is a normal author stamp (name Hello). No `role` on the message DTO in this change.
- **[Trade-off]** `/hello` remains visible. Chosen so `POST` contracts and the panel outbox stay unchanged.

## Migration Plan

1. Create-only Prisma migration for `UserRole.BOT` and `plugin_installs.persona_user_id`. Do not apply it in this change. No data SQL.
2. Deploy API. Next boot upserts hello, creates the persona user, starts hello.
3. Rollback: revert the release; BOT users and FK may remain unused. No backfill to reverse.

## Open Questions

None that change specs or tasks.

## Manual verification

Panel is unchanged. After migrate deploy, a member can post `/hello` in a chat room, see their own message immediately, then see the Hello persona reply arrive live. Disable hello and `/hello` stays a plain message. Browser sign-off is not implementation work.
