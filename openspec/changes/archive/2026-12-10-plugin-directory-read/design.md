# Design

## Context

See proposal.md (Why). The pieces this change builds on already exist:

- **Host functions:** a worker reaches the host only through birpc `HostFns`. `PluginHost.createHostFns(pluginId)` binds the plugin id and wraps every call in `plainRejection`, so only an `Error` whose message is the original message crosses the boundary. An `AppException` thrown without `detail` has its `ErrorCode` as its message.
- **Gateway ports:** `PluginHostModule` does not import feature modules. Each host function goes through a port in that module (`PluginMessageGateway`, `PluginEmbedGateway`, `PluginRoomEventGateway`), and `PluginsService` configures the port with a feature service in its constructor.
- **Visibility helpers:** `rooms/room-access.ts` has `isPluginRoomVisible`, which hides a `PLUGIN` room unless its install is enabled. `plugin-route-access.ts` builds `req.room` in `admit` from a `VisibleRoom`, whose `workspace` relation already includes the project id.
- **People search:** `PeopleService.search` already implements the exact-id and name-or-email match with the same order and limit that `users.search` needs, except that it excludes the caller.
- **Worker bundle:** the worker avoids loading `@abinest/contracts` at runtime. Type-only imports are erased by the bundler.

## Goals / Non-Goals

**Goals:**
- Follow the existing host function and gateway port path. Add no new HTTP endpoint and no new authorization path.
- Validate all inputs on the host. The worker forwards them unchanged.
- Read through Prisma Client only, with a fixed number of queries per call.

**Non-Goals:**
- Caching. Each call reads fresh, as room event ownership does.
- Sharing a service with people search or room reads. Their callers, caller exclusion and access checks differ. Only small helpers are shared.

## Decisions

### D1. One host function per lookup, one gateway port, one feature module
```mermaid
sequenceDiagram
    participant W as Plugin worker (app.users / projects / rooms)
    participant H as PluginHost (HostFns, binds pluginId)
    participant G as PluginLookupGateway
    participant S as PluginLookupsService
    participant DB as Prisma Client

    W->>H: lookupUsers / searchUsers / getProject / listProjectMembers / getRoom / listRoomParticipants
    H->>G: same call (plainRejection)
    G->>S: same call
    S->>S: parse input with contracts schema
    alt invalid input
        S-->>W: reject VALIDATION_FAILED
    end
    S->>DB: room.findUnique / project.findUnique / user.findMany / membership.findMany / roomParticipant.findMany
    alt PRIVATE room, hidden plugin room or missing room
        S-->>W: get: resolve null / participants: reject ROOM_NOT_FOUND
    else missing project on members
        S-->>W: reject PROJECT_NOT_FOUND
    end
    S->>S: map rows to plugin result shapes, build cursor page
    S-->>W: resolve result
```
- `HostFns` gains six functions, one per SDK method. The worker maps `app.users.get` to `lookupUsers` and so on in `createCtx`, next to the existing `rooms.registerType`.
- `PluginLookupGateway` lives in `PluginHostModule` and is configured by `PluginsService`, like the other ports. It takes an object with six functions, like `PluginEmbedGateway`. No lookup depends on `pluginId`, so the gateway does not pass it on.
- `PluginLookupsService` lives in a new `src/plugin-lookups/` feature module that imports only `PrismaModule`. It throws `AppException` without `detail` for the codes the spec names, so the code is the rejection message.
- Alternative considered: put the six reads into `PeopleService`, `ProjectsService` and `RoomsService`. Rejected, because those services check the caller's access and return contract DTOs for the panel. Mixing plugin-wide reads into them would put two access models in one class.

### D2. Contracts own the input and result schemas
A new `plugins/plugin-host-reads.schema.ts` in `@abinest/contracts` gets `pluginUserSchema`, `pluginMemberSchema`, `pluginProjectSchema`, `pluginRoomSchema`, the input schemas (`ids` array 1 to 100, trimmed search 2 to 120, non-empty ids) and the page schemas built with `createCursorPageSchema`. Page input is parsed with the shared `createCursorQuerySchema({ defaultLimit: 50 })`, and the SDK types it as `Partial<Pick<CursorQuery, "cursor" | "limit">>`. It is a separate file because `rooms/room.schema.ts` already imports `plugin.schema.ts`, so adding room kinds there would create an import cycle. `plugin-sdk-server` exports the result types as `z.infer` aliases through type-only imports, as it already does for `AuthUser` and `RoomKind`, so the worker bundle gains no runtime import. `PluginReqRoom` gains `projectId: string | null`.

### D3. The project's Prisma id cursor
The lists page the same way as messages, notifications and projects: the cursor is the last row's id (membership id for project members and workspace rooms, participant id for groups), and the next page adds `{ cursor: { id }, skip: 1 }` to a query ordered by `createdAt` then `id` with `take: limit + 1`. `buildCursorPage` builds the result.

Alternative considered: a keyset cursor carrying `createdAt` and `id`, which stays correct when the cursor row disappears. Rejected for consistency with the other lists; the edge cases are listed under Risks.

### D4. Room participants resolve to one of two queries
`listRoomParticipants` loads the room (`kind`, `pluginId`, `archivedAt`, `workspace.projectId`) once. `PRIVATE`, a missing room, or a hidden `PLUGIN` room (`isPluginRoomVisible`) rejects with `ROOM_NOT_FOUND`. `GROUP` queries `roomParticipant` with `leftAt: null`. Every workspace kind queries `membership` by the room's project, the same query as `projects.members`, with `role` dropped. The `room_participants` rows of workspace rooms track read state only and are not used, so a membership change is reflected immediately.

### D5. Ordering and mapping details
- `users.get` runs one `findMany({ where: { id: { in: distinctIds } } })` and reorders the rows in memory to the order of the input ids.
- `users.search` reuses the people search `where` and `orderBy` without the caller exclusion. The exact-id branch and the match query move into a shared function that `PeopleService` also calls, so the two cannot drift.
- `bot` is `role === "BOT"`. `avatarUpdatedAt` is serialized with `toISOString()`. The mapper lives in the feature module, so Prisma types do not leave the API.
- `req.room.projectId` comes from `room.workspace?.projectId ?? null` in `admit`, which also covers embed routes.

## Risks / Trade-offs

- [A plugin route passes an unchecked `roomId` from the request body to `rooms.participants` and returns the result to any caller] → `PRIVATE` rooms are excluded, scoped routes give the plugin a checked `req.room`, and the SDK doc comments and docs page tell authors to take ids from `req.room` or their own data.
- [A plugin can read every user's email] → Accepted: registry plugins are reviewed and local plugins are operator-installed. The docs page states it.
- [A large project means many birpc round trips to list everyone] → Pages hold up to 100 items. A plugin that needs a few names uses `users.get`.
- [Prisma id cursor under concurrent change] → When the cursor's membership is deleted between pages, the next page is empty, and when a group participant behind the cursor leaves, `skip: 1` drops the next participant. Accepted as in the other lists; a plugin that needs an exact list rereads from the first page.
- [People search and `users.search` share the match function] → A change to people search ordering changes plugin search too. That is intended, and the shared function has its own tests.

## Migration Plan

No database or configuration change. The SDK change is additive: plugins built for an older SDK keep working, and a plugin that uses the lookups declares an `engines.sdk` range that includes the new minor version. Rollback is a normal API redeploy.
