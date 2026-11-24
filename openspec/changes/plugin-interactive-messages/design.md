# Design

## Context

See proposal.md for motivation. Current state that shapes the approach:

- Plugins run in one `worker_threads` worker each and talk to the host over birpc (`apps/api/src/plugins/worker/plugin-worker.protocol.ts`). Values cross by structured clone, so class identity is lost at the boundary.
- Plugin server bundles carry their own copy of `@abinest/plugin-sdk-server`; panel bundles carry their own copy of `@abinest/plugin-sdk-panel`. The host and plugins already agree on shared identities through `Symbol.for` keys (`PLUGIN_CONTEXT_KEY`).
- The plugin HTTP gateway (`plugin-gateway.controller.ts`) only authenticates the session and forwards `query` and `body`. Plugin paths cannot carry `:param` segments.
- Plugin send (`MessagesService.createForPlugin`) posts as the persona in any non-archived `CHAT` or `GROUP` room without membership. Today that is safe because the `roomId` comes from a committed command message.
- Message bodies hold references as `<kind:id>` inline tokens (`packages/contracts/src/messages/inline-token.ts`). One markdown-it rule decides what is a token for the API index, the panel renderer and the editor; ids cannot contain `:`. Mentions are validated on create and patch and indexed in `message_mentions`.
- Messages are never deleted (`room-messages`), and visibility of a message is the visibility of its room.
- Room visibility lives in `loadVisibleRoom` (`apps/api/src/rooms/room-access.ts`), which throws `ROOM_NOT_FOUND` for hidden rooms.
- `ProblemDetail.code` is the closed `ErrorCode` enum.
- The panel has one global `vue-i18n` composition instance (`apps/panel/src/plugins/i18n.ts`) with `en` and `tr` and `fallbackLocale` `en`.
- Panel plugin registrations are buffered by `createSetupRegistrations` and committed by `createSlotRegistry` after `setup` settles. `PluginBoundary` renders `null` after a component error.
- The compact composer is `RichMessageField`, wrapped by `MessageComposer` (room composer) and `ThreadComposer` (announcement threads only).

## Goals / Non-Goals

**Goals:**
- Give plugins four generic primitives (composer action, embedded card and renderer, scoped routes, coded errors) plus i18n, without core learning any plugin's domain.
- Let members put a plugin card inside the text of their own messages.
- Keep plugin state in plugin storage; the host stores only what it needs to authorize.
- Keep every existing plugin (`hello`, template) working with no code change.
- Keep the host the only party that decides who may act in which room.

**Non-Goals:**
- No panel command interception: a chosen slash command still posts `<command:name>`.
- No plugin realtime channel other than `plugin.embed.updated` for an embed's room.
- No per-viewer published `data`: it is the same for every viewer of the room. Per-viewer state comes from the plugin's own scoped routes.
- No sharing a card into another room: an embed belongs to one room.
- No embeds in `PRIVATE` or `ANNOUNCEMENT` rooms.
- No embed delete API and no cleanup of embeds whose draft was never sent.
- No mobile or non-panel client rendering. Such clients show the body with `[kind]`.

## Decisions

### Overall shape

```mermaid
flowchart LR
  subgraph Panel
    MC[MessageComposer] -->|actions for room kind| RMF[RichMessageField action row]
    MC -->|onActivate room, ctx, insert, signal| PH[Plugin handler]
    PH -->|mounts own modal| PM[Plugin modal]
    PM -->|insert embedId| RMF
    MB[MessageBody] -->|plugin token + renderer| PB2[PluginBoundary: embed renderer]
    MB -->|no renderer / failure| CHIP["[kind] chip"]
    LIVE[Embed data store by embedId] -->|data prop| PB2
    REG[Panel plugin registry] --> MC
    REG --> MB
    REG -->|mergeLocaleMessage| I18N[vue-i18n global]
  end
  subgraph API
    GW[Plugin gateway] -->|scope check| ACC[loadVisibleRoom + plugin_embeds]
    GW -->|call route| HOST[PluginHost]
    MSV[MessagesService] -->|validate plugin tokens, load embeds| EMB[PluginEmbedsService]
    EMB --> DB[(plugin_embeds)]
    EMB -->|post publish| RT[Realtime fan-out]
    MSV -->|post-commit| RT
  end
  subgraph Worker
    W[Plugin worker] -->|embeds.create / embeds.publish RPC| HOST
    W --> PDB[(plugin schema)]
  end
  PB1 -->|api.post room route| GW
  PB2 -->|api.get / post embed route| GW
  HOST --> W
  HOST --> EMB
  RT -->|message.created / message.updated| MB
  RT -->|plugin.embed.updated| LIVE
```

### Entry point: declarative composer action, plugin-owned UI

The plugin declares `{ id, label, icon, roomKinds, onActivate }`. `MessageComposer` reads the committed actions for the room kind and passes them to `RichMessageField` as a prop that renders buttons after the attach control. Activating one calls `onActivate` with the plugin runtime context (`pluginId`, `version`, `api`, `t`, `locale`) plus `roomId`, `roomKind`, `insert(embedId)` and an `AbortSignal`. The host draws no dialog: the plugin mounts its own modal on the shared Vue and Naive UI and owns its focus, Escape handling and unmounting. The composer aborts the signal when `roomId` changes or the composer unmounts, so a plugin modal can close instead of holding a stale room. A throwing or rejecting handler is logged and the composer stays usable. `ThreadComposer` and edit mode pass no actions.

`insert(embedId)` validates the id against the token grammar and calls an exposed `RichMessageField` method that inserts a `pluginEmbed` atom node at the caret. The node serializes to `<plugin:{embedId}>` the same way mention nodes serialize to `<mention:id>`, and parses back from a stored body using the message's `embeds` for the `[kind]` label. Nothing is sent until the member sends.

Alternatives considered:
- *Panel command hook* (picking `/poll` runs panel code instead of posting): needs composer interception and changes the `message-commands` contract.
- *Server-declared modal schema* (Slack/Discord style): portable to non-web clients, but needs a form DSL and a reply channel to one socket after an async command dispatch.
- *Host-owned dialog mounting a plugin component* (built first, then replaced): consistent chrome and room-switch handling for free, but plugins cannot open anything the host did not anticipate. Plugins already run unsandboxed in the page, so a host dialog could not stop a plugin from mounting its own modal anyway; the signal restores the one guarantee that mattered, closing on room change.
- *Free-form toolbar slot component*: every plugin would have to re-create the button style and the disabled state, which the declarative action avoids.

### Embeds: a host link table, state stays in the plugin

```mermaid
erDiagram
  Room ||--o{ PluginEmbed : "cascade"
  PluginEmbed {
    string id PK "cuid, the token id"
    string pluginId
    string kind
    string ref "plugin's own id, e.g. poll id"
    string roomId FK
    datetime createdAt
  }
```

`plugin_embeds` holds only what the host needs to decide things without calling a worker: which plugin, kind and ref a token means, and which room the card belongs to. Unique `(pluginId, kind, ref)` lets `embeds.publish(kind, ref, data)` find the row without the plugin tracking host ids. No relation to `PluginInstall`, so an uninstall never cascades into embeds and a reinstall brings cards back. No relation to `Message`: the embed exists before the message that holds it is sent, and messages are never deleted, so a message link would add a claim step and no cleanup.

The token holds the host id (`<plugin:cm3x>`), which fits the shared `<kind:id>` grammar unchanged. A token can only resolve to a row the host created, so a member cannot point a card at a plugin and ref of their choice.

Alternatives considered:
- *Four nullable content columns on `messages`* (the first version of this change): one card per message, written only by plugin persona messages, so members could not put a card in their own text.
- *Token `<plugin:{pluginId}:{kind}:{ref}>`*: needs a grammar change for every token kind, and the host could not check the room without asking the plugin.
- *Bind the embed to a message*: needs a claim when the first message holding the token commits; visibility is the same as the room's.
- *Plugin decides whether a token pasted into another room may load*: published data would already reach that room before the plugin is asked.

### Token validation on message writes

`MessagesService` create and patch (member and plugin paths) run `extractInlineTokens`, collect `plugin` ids outside code, and load them with one `findMany({ where: { id: { in } } })` inside the write transaction. Any id that is missing or whose `roomId` differs from the message's room rejects the write with `EMBED_INVALID` before anything is stored, next to the existing mention validation. Bodies without plugin tokens skip the query.

### `embeds` on message reads

The mapper input gains the embed rows for a message. List, read by id, create, patch and the realtime payloads collect plugin token ids for the whole page, load them in one `findMany` filtered by `roomId`, and give each message the rows its body references, in order of first appearance. Rows from other rooms are dropped, so a stale or foreign token renders as `[plugin]`. Previews (`messagePreview` in contracts) take an optional embed-kind label map like the mention label map; the reply banner mapper and search pass it.

### Live data: publish, not store

```mermaid
sequenceDiagram
  participant K as Voter's card
  participant G as Plugin gateway
  participant DB as Prisma
  participant H as PluginHost
  participant W as Plugin worker
  participant E as PluginEmbedsService
  participant R as Realtime
  participant O as Cards of room subscribers
  K->>G: POST /api/v1/ext/poll-plugin/votes {embedId, optionIds}
  G->>G: authenticate session (401)
  G->>G: read embedId (422)
  G->>DB: plugin_embeds by id
  G->>G: unknown or other plugin -> 404 EMBED_NOT_FOUND
  G->>DB: loadVisibleRoom(userId, embed.roomId)
  G->>G: hidden 404 / kind 409 / archived 409
  G->>H: call route handle(req with room, embed)
  H->>W: invoke route
  W->>W: upsert vote for req.embed.ref (plugin schema)
  W->>H: rpc publishEmbed(kind, ref, data)
  H->>E: publish(pluginId, kind, ref, data)
  E->>DB: plugin_embeds by (pluginId, kind, ref)
  E->>R: plugin.embed.updated to embed room
  W-->>H: result
  H-->>G: result
  G-->>K: 200 JSON
  R-->>O: plugin.embed.updated {embedId, data}
```

The card loads its full state (labels, the viewer's own vote, counts allowed for that viewer) from the plugin's `embed`-scoped `GET` route when it mounts. The plugin's own storage already holds that, and labels and per-viewer values do not belong in a broadcast, so a stored host snapshot would save no request. `publish` only fans out: the payload is validated (JSON object, at most 4096 UTF-8 bytes), the event is emitted to the embed's room the same way `message.updated` reaches room subscribers, and nothing is written. The panel keeps the last `data` per `embedId` for the open room, so every copy of a card updates from one event. Events missed while disconnected are not replayed; a card that needs fresh state after a reconnect refetches through its own `GET`.

`data` is visible to every subscriber of the room through the websocket frame. Plugins must keep per-user or hidden values out of it. The plugin SDK docs state this.

Alternative: a bare "changed" event and every open card refetches. One vote in a 200-member room becomes 200 GETs.

### Route scopes in the gateway

The route registry stores `scope` and `roomKinds` and validates them with the existing atomic registration. The gateway runs, in order: session, target id read, access check, then `handle` with `req.room` / `req.embed`. The `room` scope serves the create step (the plugin needs a room it may create an embed in); the `embed` scope serves every card request (the sequence above).


Alternative: an imperative `app.rooms.access(userId, roomId)` RPC. More flexible, but every handler must remember to call it and to cross-check the target's room; the embed scope removes both mistakes because `ref` and the room come from the stored row.

### Plugin HTTP errors across the worker boundary

`PluginHttpError` carries a brand property under `Symbol.for("abinest.plugin-http-error")` so the host-side worker entry recognises errors thrown from a plugin's own bundled SDK copy (`instanceof` would fail). The worker's route invoker catches a branded error and returns a tagged result `{ pluginHttpError: { status, code } }` instead of rejecting. The gateway maps it to `AppException(PLUGIN_REJECTED, { status, detail })` with a `pluginCode` extension member. Status is limited to `400/403/404/409/422` so plugins cannot imitate `401` (session redirect) or `5xx`.

Alternative: widening `ProblemDetail.code` to any string. That loses the closed enum the panel uses to map host errors.

### Plugin i18n through the host instance

`ctx.i18n.register(catalogs)` buffers catalogs; at commit the registry calls `i18n.global.mergeLocaleMessage(locale, { plugins: { [pluginId]: catalog } })` for each supported locale. The runtime plugin context gains `t(key, values?)` (prefixing `plugins.<pluginId>.`) and a readonly `locale` ref, both backed by the host composer. `usePluginI18n()` in the SDK reads them from the injected context, so the SDK never imports `vue-i18n`. Host-drawn labels go through the same prefixing translate.

The host's `MessageSchema` type does not know plugin keys, so the host translate for plugin keys uses a narrow wrapper with a comment explaining the cast.

Alternative: each plugin bundles its own `vue-i18n` and the host passes only the locale. Duplicates the library per plugin and still leaves host-drawn labels untranslated.

### Plain-text escape helper

`escapeMessageText(text)` backslash-escapes every ASCII punctuation character. markdown-it treats a backslash before ASCII punctuation as a literal, and the inline token grammar treats `\<` as text (`message-inline-tokens`). The result renders as the input text and holds no token, so `createForPlugin` stores no mention rows and triggers no embed check.

### Host user chip and room people lookup

Plugins only know user ids, and the host has no non-admin user-by-id read; person surfaces are filled from identities already on payloads. The chip therefore needs a room-scoped lookup: `GET /api/v1/rooms/:id/people?ids=` returns the same public fields as `messageAuthorSchema` for ids that can see the room. Visibility per id reuses the room rules (project membership for `ANNOUNCEMENT` / `CHAT`, participant row for `PRIVATE` / `GROUP`) in one `findMany` per rule, not per id.

The SDK exports a `UserChip` component that reads a host-provided component from the injected plugin context and renders it, the same `Symbol.for` pattern as the context itself. The host component collects ids requested in the same tick per room into one TanStack Query keyed by room and sorted ids, then renders `PersonHotspot` with the resolved identity, or a neutral "Unknown user" label.

Alternatives: a server RPC `app.users.describe(ids)` (puts names and emails inside plugin workers and leaves styling to each plugin); deferring the voter list (drops a poll setting the user asked for).

### Panel registry and boundary changes

`createSetupRegistrations` grows `composer`, `embeds` and `i18n` buffers alongside `slots` and returns one bundle from `finish()`, or null when anything was invalid. The registry keeps actions ordered by `pluginId` then registration order, and embed renderers in a map keyed by `pluginId + kind`. `PluginBoundary` gains a `fallback` render function (used by `MessageBody` to render the `[kind]` chip) and emits `failed` (used by `MessageBody` to switch an embed card to its fallback).

## Risks / Trade-offs

- [Abandoned drafts leave embeds behind] → A member who creates a poll and never sends leaves a plugin row and a `plugin_embeds` row that no message shows. Rows are small; cleanup is a later change.
- [One request per card on mount] → A page with many cards makes one plugin `GET` each. Cards mount with their rows; batching can come later without a contract change for messages.
- [Plugins may put private values in published `data`] → Spec and docs state that `data` reaches every room subscriber; the poll plugin keeps hidden counts out of it.
- [Members may paste a token into another room] → Message writes reject it with `EMBED_INVALID`; typed token text is escaped by the composer anyway.
- [Plugin catalogs inflate the global i18n instance] → Catalogs are namespaced and loaded only for listed plugins; a disabled plugin's keys disappear on the next page load like its components.
- [Plugin-owned modals get no host help] → The host no longer closes, traps focus in, or contains errors from a plugin modal. The abort signal covers room changes; a modal that throws is the plugin's to contain. The SDK docs say so.
- [Brand symbol spoofing by a plugin] → A plugin can only spoof its own error responses; status and code are still validated by the host.
- [SDK version bump breaks existing plugins] → The launch check compares `engines.sdk` with semver, and `^0.1.0` excludes `0.2.0`. The pending `generic-inline-tokens` changeset already marks the SDK `minor` in the fixed `@abinest/*` group, so the next release is `0.2.0` whatever this change adds and a patch bump is not possible. Both SDKs get `minor` changesets; `hello`, the template and `poll-plugin` move `engines.sdk` to `^0.2.0` when that release ships, and the release notes say so.

## Migration Plan

1. Generate the create-only migration for `plugin_embeds`; deploy with `db:deploy`. No backfill, `messages` untouched.
2. Ship contracts, API and panel together; publish both SDKs with `minor` changesets in the `0.2.0` release and move the `engines.sdk` range of existing plugins to `^0.2.0` with it.
3. Rollback: revert the API and panel. The table can stay; stored `<plugin:id>` tokens then render as unknown-kind source text.

## Manual verification

- In a `CHAT` room with a test plugin loaded, the action button sits after the paperclip on the same row, in light and dark themes.
- Activating the action calls the test plugin's handler, which opens its own modal.
- Switching rooms with that modal open aborts the signal and the plugin closes it.
- After the plugin inserts a card, the draft shows a `[kind]` chip at the caret, and sending shows the card inside the message text.
- Two browser sessions in the same room see a card's published data change at the same time.
- Disabling the plugin and reloading shows `[kind]` in place of the card.
- Switching the panel locale updates the action tooltip and the plugin component text without a reload.
