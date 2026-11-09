# Design: add-plugin-registry

## Context

See proposal.md for motivation. Persistence, catalog HTTP, slot visibility, poll tables, and events live in the delta specs (`plugins`, `poll-plugin`, `workspace-rooms`, `room-messages`, `message-composer`, `panel-directory-shell`, `realtime-room-events`).

Today there is no plugin table, catalog, or slot registry. Features are Nest modules in `AppModule` and Vue routes compiled into the panel. Admin navigation is Users only (`UserMenu` admin group). `RoomHeader` exposes `#actions`; `RoomView` fills it with mute. Composer format row has attach. `Message` has no plugin pointer. `GET /rooms/:id` has `projectSlug` for workspace rooms and null for `PRIVATE` / `GROUP`. Prisma Client can express install upsert/delete and disable upsert/delete. It cannot `CREATE SCHEMA` or `CREATE TABLE` in a schema the host client does not model.

## Goals / Non-Goals

**Goals:**

- One compile-time registry file per app so `RoomView` and `AppModule` never name `@app/plugin-poll`.
- Install applies first-party SQL onto `plugin_<id>` in the same database.
- Poll proves `composer-actions` and `message-type` plus plugin HTTP and migrate.

**Non-Goals:**

- Runtime `import(url)` of third-party bundles.
- Sharing a Prisma migrate history between host and plugins.
- Putting poll models in `apps/api/prisma/schema.prisma`.

## Decisions

### Implementation overview

```mermaid
flowchart TD
  subgraph catalog [First-party catalog]
    Manifest["plugin.json id poll"]
  end
  subgraph admin [Platform ADMIN]
    View["/plugins"]
    View -->|POST install| Api
  end
  subgraph api [API]
    Api[PluginsService]
    Runner[SQL runner]
    HostDb[(public PluginInstall PluginMigration Message)]
    PollDb[("plugin_poll polls votes")]
    Api --> Runner
    Runner -->|CREATE SCHEMA plus tables| PollDb
    Api --> HostDb
  end
  subgraph panel [Panel]
    Registry["registry.ts one import list"]
    Slot["PluginSlot"]
    Composer[MessageComposer]
    Stream[MessageStream]
    Registry --> Slot
    Composer --> Slot
    Stream --> Slot
  end
  Manifest --> Api
  Manifest --> Registry
```

### Catalog is shipped manifests, not a store

`packages/plugins/poll/plugin.json` holds `id`, `name`, `version`, `slots`. API `apps/api/src/plugins/first-party.ts` and panel `apps/panel/src/plugins/registry.ts` import those manifests (and the poll server/webapp register functions). New first-party plugin = workspace package + one line in each registry file. Alternative considered: remote `index.json` URL (`load-plugins-from-store`). Rejected for this change; rebuild-free third-party load is a later product.

### SDK and dual package exports

`@app/plugin-sdk` holds the closed slot names, `register(registry)` types, and host-facing plugin HTTP/error helpers. `@app/plugin-poll` depends on the SDK and `@app/contracts` only for shared error/message envelopes; poll Zod lives in the plugin package. `@app/contracts` gains catalog/install/disable DTOs, `pluginId`/`pluginRef` on `messageSchema`, `poll.updated`, and the new `ErrorCode` values.

Poll package layout:

```
packages/plugins/poll/
  plugin.json
  src/manifest.ts
  src/webapp/          register composer-actions + message-type
  src/server/          Nest dynamic module
  src/contracts/       poll Zod
  prisma/schema.prisma @@schema("plugin_poll")  -- generates poll Prisma client
  prisma/sql/001_init.sql
```

Panel Vite compiles `./webapp`. API loads `./server`. Alternative: in-tree Vue under `apps/panel`. Rejected: that reintroduces the `RoomView` import.

### Same database, schema per plugin

One `DATABASE_URL`. Host client stays `public`. Poll client uses `schemas = ["plugin_poll"]`. Alternative considered: separate database per plugin (no FK, extra pools) and same-schema prefixed tables (host `db pull` swallows them). Specs require FK from `plugin_poll.polls.message_id` to `public.messages(id)`.

### SQL runner, not plugin `prisma migrate`

Host `_prisma_migrations` stays exclusive to `apps/api/prisma`. Install reads each shipped SQL file for that plugin, skips filenames already in `PluginMigration`, applies the rest in order, then inserts `PluginMigration` (`pluginId`, `filename`, sha256 `checksum`).

`CREATE SCHEMA` / `CREATE TABLE` in `plugin_poll` cannot be expressed by the host Prisma Client query API (no DDL, and those tables are not host models). The runner MUST apply each first-party SQL file with a parameterized tagged template only where values exist; `001_init.sql` is a constant committed string with a hardcoded schema name `plugin_poll` and MUST be executed via `$executeRaw` on that constant (no request-body interpolation). A comment at the call site MUST state that Prisma cannot emit schema DDL. User-supplied `pluginId` never concatenates into SQL; the catalog allowlist maps `poll` to that file set.

After tables exist, all poll DML uses the poll Prisma Client (`findMany`, `create`, `upsert`). Host DML stays on the host client.

### Poll create uses host message then poll rows

```mermaid
sequenceDiagram
  participant Panel
  participant PollApi as Poll controller
  participant Host as MessagesService
  participant HostDb as public
  participant PollDb as plugin_poll
  participant Rt as Realtime

  Panel->>PollApi: POST /rooms/:id/polls
  PollApi->>PollApi: installed AND not disabled
  PollApi->>Host: createPluginChat(pluginId poll, pluginRef id, body question)
  Host->>HostDb: message row
  PollApi->>PollDb: poll plus options
  alt poll write fails
    PollApi->>HostDb: delete message
  end
  PollApi->>Rt: message.created
  PollApi-->>Panel: poll payload
```

Host `MessagesService` gains an in-process `createPluginChat` used only by plugin modules (same sequence, mention, unread, `emitAfterCommit` path as chat, plus `pluginId`/`pluginRef`, no attachments). Two Prisma clients cannot share one `$transaction`. If the poll write throws, the handler deletes the message so the spec's both-or-neither holds on the request path. A crash between the two writes can leave a plugin message without a poll; the card treats `POLL_NOT_FOUND` as an empty state.

Vote `upsert`s `(poll_id, user_id)` on the poll client, then `emitAfterCommit` of `poll.updated`.

### Slot host

```mermaid
flowchart LR
  RoomGet["GET /rooms/:id activePluginIds"] --> Composer
  RoomGet --> Stream
  Registry["panel registry.ts"] --> Slot
  Composer --> Slot
  Stream --> Slot
  Slot -->|"composer-actions if poll in ids"| Anket[Poll dialog]
  Slot -->|"message-type if pluginId poll"| Card[Poll card]
```

`PluginSlot` takes a slot name plus `activePluginIds` (composer) or `pluginId` (stream). `RoomView` / `MessageComposer` / `MessageStream` never import `@app/plugin-poll`. Mute stays host `#actions`.

Controllers for poll stay registered at boot (compile-time module). They enforce `PLUGIN_INACTIVE` when the install/disable check fails so uninstall does not require unloading Nest.

### Panel surfaces

`/plugins` next to Users, `requiresRole: ADMIN`. Project detail: Naive `NSwitch` per installed plugin for membership admins. Operate-mode: named Naive components, default light/dark, no `themeOverrides`.

## Risks / Trade-offs

- [Two-client create is not one DB transaction] → Compensating message delete on poll failure; card handles missing poll.
- [Uninstall leaves `plugin_poll` data] → Spec: no DROP. Reinstall skips applied filenames; votes remain.
- [Registry still names `@app/plugin-poll` in one file] → Isolated to `first-party.ts` / `registry.ts`. Views stay plugin-agnostic.
- [SQL runner is DDL] → First-party files only; schema name constant; DML stays Prisma Client.

## Migration Plan

1. Host create-only migration `add_plugin_registry` (three models + `Message.pluginId`/`pluginRef`). Apply locally via hard reset per API convention. No backfill. Seed does not install `poll`.
2. Deploy API + panel together (new error codes, message shape, `poll.updated`).
3. Admin Install creates `plugin_poll` on that instance.
4. Rollback: Uninstall hides slots; host migration rollback is a normal Prisma reverse on a fresh reset. Do not DROP `plugin_poll` automatically.

## Manual verification

- Admin `/plugins`: Install poll, Uninstall, second Install does not duplicate SQL.
- Project admin switch off: Anket disappears; existing cards read-only.
- Member in a `CHAT` room: Anket dialog, two options, vote, second vote replaces, another tab updates counts.
- `PRIVATE` room: no Anket.
- `USER` role: no `/plugins` entry.

## Open Questions

None. Reserved SDK names for slash/mention/webhook/directory/route/bot stay undocumented in this change's runtime; they are not shipped slot ids.
