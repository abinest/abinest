# Proposal

## Why

Plugins can only react to a posted `<command:name>` message and answer with a plain-text body. A plugin cannot open a form for the user, cannot put an interactive card inside a member's message, cannot keep that card live as state changes, cannot tell whether a caller may act in a room, and cannot return a meaningful error code. The first consumer is a poll plugin (create a poll in its own dialog, place it in your own message, others vote on the card without posting a new message), but every interactive plugin needs the same host primitives.

## What Changes

- **Composer actions.** A panel plugin declares a toolbar action (`id`, label key, icon, room kinds, `onActivate` handler) during `setup`. The compact composer of a `CHAT` or `GROUP` room renders the action after the attach control. Activating it calls the handler with the plugin context, the room, an `insert` function and an `AbortSignal`. The plugin mounts its own modal or other UI; calling `insert` with an embed id puts a card chip into the member's draft, and the signal aborts when the room changes.
- **Plugin embeds.** A plugin registers a card for a room with `embeds.create({ roomId, kind, ref })` and gets a host embed id. The host stores only that link (`plugin_embeds`: plugin, kind, ref, room); the plugin keeps the card's state in its own storage. Members place the card in their text as the inline token `<plugin:{embedId}>`. Message create and patch reject a token whose embed is unknown or belongs to another room (`EMBED_INVALID`).
- **Live card data.** `embeds.publish(kind, ref, data)` sends a `plugin.embed.updated` event with an opaque JSON object of at most 4096 bytes to everyone subscribed to the embed's room. The host does not store `data` and does not touch any message.
- **Embed renderers.** A panel plugin declares a renderer for one of its embed kinds. The message stream renders it as a block where the token sits, keeps the surrounding text, and falls back to a `[kind]` chip when no renderer is loaded or the renderer fails. Messages expose the embeds they reference as `embeds` on every read and message event. Previews show `[kind]`.
- **Route scopes.** A plugin route may declare `scope` `room` or `embed`. The host reads the target id from the request, checks visibility, room kind and archived state with its own data, and passes a trusted `req.room` / `req.embed` to `handle`. The handler never runs for a caller who fails the check.
- **Plugin HTTP errors.** The server SDK exports `PluginHttpError(status, code)`. The gateway turns it into a `problem+json` response with a host code and the plugin's own code. Other throws keep returning `500` without leaking text.
- **Plugin i18n.** A panel plugin registers `en` (required) and other locale catalogs during `setup`. The host merges them under `plugins.<pluginId>`. Declarative labels are keys in that namespace. Plugin components translate through the SDK and follow the panel locale.
- **Host user chip.** The panel SDK exports a user chip that a plugin component renders with `roomId` and `userId`. The host resolves the identity through a new room people lookup (`GET /api/v1/rooms/:id/people`) and renders the shared person presentation, so plugins can show people without ever receiving names or emails.
- **Plain-text escape.** The server SDK exports a helper that turns user-provided text into a body that renders literally, so a plugin cannot accidentally emit mention, command or plugin tokens from user input.
- **Persisted data.** A new `plugin_embeds` table; the `messages` table does not change. The `ErrorCode` set gains `PLUGIN_REJECTED`, `EMBED_INVALID` and `EMBED_NOT_FOUND`. The delta specs enumerate every schema change.
- Both plugin SDKs get a `minor` changeset. The pending `generic-inline-tokens` changeset already makes the next release `0.2.0` for the fixed `@abinest/*` group, and the host's engines check reads `^0.1.0` as `<0.2.0`, so every existing plugin (`hello`, the template, `poll-plugin`) moves its `engines.sdk` to `^0.2.0` at that release. Plugins that use the new APIs also declare `^0.2.0`.

No existing behaviour is removed. Slash commands, `room.header.actions`, and plugin sends keep working unchanged.

## Capabilities

### New Capabilities

- `plugin-message-content`: plugin embeds — the host link table, the `plugin` token and its validation on message writes, `embeds` on message reads and events, live data through `plugin.embed.updated`, embed renderers in the stream and the text fallback.
- `plugin-composer-actions`: declarative composer toolbar actions registered by panel plugins, the handler call with the room, an `insert` function and an abort signal, and inserting the resulting card into the draft.
- `plugin-i18n`: per-plugin locale catalogs merged into the panel's i18n under a plugin namespace, translation of declarative labels, and the SDK translation accessor.

### Modified Capabilities

- `message-inline-tokens`: `plugin` becomes a known token kind; only the host inserts it, and the editor shows it as an atomic chip.
- `plugins`: the worker plugin context gains `embeds.create`, `embeds.publish` and the escape helper; the handler response rule carves out `PluginHttpError`; new requirements for route scopes `room` and `embed` and for plugin HTTP errors.
- `plugin-panel-ui`: setup-time registration covers composer actions, embed renderers and locale catalogs with the same all-or-nothing commit; the plugin context is readable from every host-mounted plugin component; the panel SDK exports the new registration types, translation accessor, error field and a host user chip.
- `workspace-rooms`: a caller who can see a room resolves the public identity of people who can see that room.

## Impact

- **Database:** new `PluginEmbed` model (`plugin_embeds`: `id`, `pluginId`, `kind`, `ref`, `roomId`, `createdAt`), unique `(pluginId, kind, ref)`, index on `roomId`, cascade from `Room`. Create-only migration, no backfill. `Message` is unchanged.
- **Contracts:** `plugin` inline token kind and preview text; `messageSchema` gains `embeds`; new realtime event `plugin.embed.updated`; `ErrorCode` gains `PLUGIN_REJECTED`, `EMBED_INVALID`, `EMBED_NOT_FOUND`; the problem detail gains an optional `pluginCode` member.
- **API:** new `GET /api/v1/rooms/:id/people`; a plugin embeds service (create, publish, token validation, batched lookup for message pages); `MessagesService` create and patch validate plugin tokens; message mappers and search previews; plugin gateway (scope checks, plugin error mapping); route registry validation; worker protocol (new RPCs, tagged error results); realtime fan-out of `plugin.embed.updated`.
- **Panel:** `RichMessageField` / `MessageComposer` (action row, handler call and abort signal, plugin chip node and insert), `MessageBody` / `MessageStream` (card at the token position, fallback chip, live data by embed id), panel plugin registry and loader (new registrations, i18n merge), `PluginBoundary` (fallback rendering), `PluginApiError` (`pluginCode`), a host user chip backed by a batched people query and `PersonHotspot`.
- **SDKs:** `@abinest/plugin-sdk-server` and `@abinest/plugin-sdk-panel` new exports and `minor` changesets (released as `0.2.0` with the pending inline-token change); the host reads the SDK version from the installed package, so no constant changes.
- **Docs:** plugin SDK reference pages in `abinest/docs` (server context, embeds, routes, panel registrations, i18n, errors).
- **Consumers:** `hello-plugin` and `plugin-template` keep working without changes. The poll plugin is planned as a separate change in its own repository.
