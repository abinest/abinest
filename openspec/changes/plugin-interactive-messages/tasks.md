# Tasks

## 0. Branch

- [x] 0.1 Create git branch `feat/plugin-interactive-messages` from `main` with `git switch -c feat/plugin-interactive-messages main`, and verify `git branch --show-current` prints it

## 1. Contracts

- [x] 1.1 Add `PLUGIN_REJECTED` (default `400`) to `ErrorCode` and an optional `pluginCode` string to the problem detail schema; verify with a contracts unit test that parses a `409` `PLUGIN_REJECTED` problem with `pluginCode` `POLL_CLOSED`
- [x] 1.2 Remove the superseded message content work: `messageContentSchema` and its constants, `content` on `messageSchema`, `test/messages/message-content.spec.ts`, and the `content: null` placeholders in `messages.mapper.ts`, `messages.service.spec.ts`, `plugin-message-command.listener.spec.ts` and `outbox-files.spec.ts`; verify `git diff main` shows none of them
- [x] 1.3 Add `EMBED_INVALID` (default `422`) and `EMBED_NOT_FOUND` (default `404`) to `ErrorCode`, with `en` and `tr` entries under `errors` in the panel locales; verify with the error code unit test
- [x] 1.4 Add `plugin` to the known inline token kinds and an optional embed-kind label map to `messagePreview` that renders a plugin token as `[kind]`, or `[plugin]` without a label; verify with unit tests that `Lunch? <plugin:cm3x>` yields one `plugin` token, that `` `<plugin:cm3x>` `` and `\<plugin:cm3x>` yield none, and both preview outputs
- [x] 1.5 Add `messageEmbedSchema` (`id`, `pluginId`, `kind`, `ref`) and `embeds: messageEmbedSchema.array()` on `messageSchema`, an `embedDataSchema` (JSON object, at most 4096 UTF-8 bytes) and the `plugin.embed.updated` realtime event schema (`roomId`, `embedId`, `pluginId`, `kind`, `data`); add `embeds: []` to the existing message fixtures that need it; verify with unit tests for data at and over the byte cap, multi-byte text, array data, and that `message.created`, `message.updated` and the new event parse
- [x] 1.6 Build contracts and run `pnpm exec turbo run lint typecheck test --filter=@abinest/contracts`

## 2. Embed storage and message API

- [x] 2.1 Remove the four `content*` fields from `Message` in `schema.prisma` and delete the unapplied, uncommitted migration folder `20261120085639_message_plugin_content`; add the `PluginEmbed` model (`plugin_embeds`, camelCase columns, unique `(pluginId, kind, ref)`, index on `roomId`, cascading relation to `Room`, no relation to `PluginInstall` or `Message`); generate the migration with `pnpm --filter @abinest/api db:create-migration --name plugin_embeds`, regenerate the client, and verify the SQL only creates `plugin_embeds` with its unique index, index and foreign key and touches no other table
- [x] 2.2 Add `PluginEmbedsService.create(pluginId, { roomId, kind, ref })` that accepts only existing, non-archived `CHAT` / `GROUP` rooms and the kind and ref grammars and rejects a duplicate `(pluginId, kind, ref)`; verify with service tests for a chat room, a private room, an archived room, a bad kind, a duplicate ref, and the same ref under another plugin
- [x] 2.3 Add batched helpers to `PluginEmbedsService`: validate the plugin token ids of a body for a room (one `findMany`, `EMBED_INVALID` for a missing or foreign-room id) and load embeds for a page of messages (one `findMany` filtered by room); verify with unit tests for valid, missing, foreign-room, code-only and repeated tokens, and that a page issues one query
- [x] 2.4 Call the token validation inside the create and patch transactions of every `MessagesService` write path (member chat, private, group, announcement, reply, patch and `createForPlugin`); verify with `messages.service.spec.ts` cases for a valid token, a foreign-room token (`422 EMBED_INVALID`, nothing stored), an unknown id, a patch adding a foreign token (body unchanged), and a body without tokens issuing no embed query
- [x] 2.5 Map `embeds` in the message mapper for list, read by id, create, patch and realtime payloads in first-appearance order with duplicates dropped, and pass embed-kind labels to the reply banner preview and search previews; verify with `messages.mapper.spec.ts` and search tests for a message with a card, without a card, with a repeated token, and the `[poll]` preview
- [x] 2.6 Add `PluginEmbedsService.publish(pluginId, kind, ref, data)` that validates `data` with the contracts schema, rejects an unknown `(pluginId, kind, ref)`, stores nothing, and emits `plugin.embed.updated` to the embed's room through the realtime room fan-out; verify with tests for delivery to a room subscriber, no delivery outside the room, unknown ref, oversized data, and no `message.updated` or `room.unread.updated`
- [x] 2.7 Run `pnpm exec turbo run lint typecheck test --filter=@abinest/api`

## 3. Server SDK and worker bridge

- [x] 3.1 Extend the server SDK types: `embeds.create({ roomId, kind, ref })` resolving `{ id }`, `embeds.publish(kind, ref, data)`, route `scope` (`room` | `embed`) / `roomKinds`, `PluginReqCtx.room` and `PluginReqCtx.embed`; verify with `pnpm --filter @abinest/plugin-sdk-server typecheck`
- [x] 3.2 Add `PluginHttpError` with the `Symbol.for("abinest.plugin-http-error")` brand and status / code validation, and an `isPluginHttpError` guard that works across bundle copies; verify with SDK unit tests for valid construction, rejected status `500`, rejected code `bad`, and brand detection on a plain object carrying the symbol
- [x] 3.3 Add `escapeMessageText(text)` that backslash-escapes ASCII punctuation; verify with SDK unit tests that the escaped form of `<mention:everyone> <plugin:cm3x> **hi**` renders through the contracts markdown pipeline as that literal text and yields no inline tokens
- [x] 3.4 Extend the worker protocol and worker entry: host RPCs `createEmbed` and `publishEmbed`, `embeds.create` / `embeds.publish` on the worker context, and the route invoker returning a tagged `{ pluginHttpError: { status, code } }` result for branded errors; verify with `plugin-host.test.ts` cases using a fixture plugin that creates and publishes an embed and throws `PluginHttpError`
- [x] 3.5 Wire `PluginsService` / the host bridge to `PluginEmbedsService` with the calling plugin id; verify with a bridge unit test that a plugin can only publish for its own embeds
- [x] 3.6 Add a `minor` changeset for `@abinest/plugin-sdk-server` naming the new exports and that plugins using them declare `engines.sdk` `^0.2.0`, and run `pnpm exec turbo run lint typecheck test build --filter=@abinest/plugin-sdk-server`

## 4. Route scopes and plugin errors in the gateway

- [x] 4.1 Validate `scope` (`room` | `embed`) and `roomKinds` in `PluginRouteRegistry` under the atomic registration rule (scope requires session auth, `roomKinds` requires scope, non-empty distinct known kinds); verify with `plugin-route-registry.spec.ts` cases for a scoped public route, `roomKinds` without scope, empty `roomKinds`, an unknown scope and a valid scoped route
- [x] 4.2 Implement the gateway order session → target id → access check → `handle`: read `roomId` / `embedId` from query for `GET` / `DELETE` and body otherwise (`422` when missing), use `loadVisibleRoom` for visibility (`404 ROOM_NOT_FOUND`), apply `roomKinds` (`409 ROOM_KIND_INVALID`) and archived on non-GET (`409 ROOM_ARCHIVED`), and pass `req.room`; verify with `plugin-gateway.controller.spec.ts` cases for each outcome and that `handle` does not run on rejection
- [x] 4.3 Implement the embed scope: load the `plugin_embeds` row by id, `404 EMBED_NOT_FOUND` for an unknown or other-plugin embed, then the room checks on its `roomId`, and pass `req.room` plus `req.embed` (`id`, `kind`, `ref`); verify with gateway tests for own embed, other plugin's embed, unknown id, hidden room and archived room write
- [x] 4.4 Pass `req.room` and `req.embed` as null for unscoped routes and `req.embed` as null for `room` routes; verify the existing hello ping gateway test still passes and asserts both are null
- [x] 4.5 Map a tagged plugin error result to `AppException(PLUGIN_REJECTED)` with the plugin status, a safe `detail` and a `pluginCode` problem member, and keep other throws as `500` without leaked text; verify with gateway tests for `409 POLL_CLOSED` and for a plain `Error("secret")`
- [x] 4.6 Run `pnpm exec turbo run lint typecheck test --filter=@abinest/api`

## 5. Panel SDK

- [x] 5.1 Add panel SDK types and context members: `ctx.composer.registerAction`, `ctx.embeds.registerRenderer`, `ctx.i18n.register`, composer dialog props (`roomId`, `roomKind`) and emits (`close`, `insert: [embedId: string]`), embed renderer props (`embedId`, `roomId`, `kind`, `embedRef`, `data` nullable), catalog type, and runtime `t` / `locale`; verify with `pnpm --filter @abinest/plugin-sdk-panel typecheck`
- [x] 5.2 Add `usePluginI18n<Catalog>()` returning `{ t, locale }` from the injected plugin context without importing `vue-i18n`, and `pluginCode` on `PluginApiError`; verify with SDK unit tests and a type test that `t` rejects an unknown key for a typed catalog and that a renderer whose props omit `embedId` fails typechecking
- [x] 5.3 Add a `minor` changeset for `@abinest/plugin-sdk-panel` and run `pnpm exec turbo run lint typecheck test build --filter=@abinest/plugin-sdk-panel`

## 6. Panel registry, i18n and boundary

- [x] 6.1 Extend `createSetupRegistrations` with composer, embed renderer and i18n buffers that validate action ids, room kinds, label / title presence, renderer kind grammar and duplicates, catalog shape and a required `en`, and return one bundle or null from `finish()`; verify with `panel-plugin-registry.spec.ts` cases for each invalid input discarding all registrations and for late registration throwing
- [x] 6.2 Commit actions (ordered by `pluginId`, then registration order), embed renderers (keyed by `pluginId` + `kind`) and catalogs (merged with `mergeLocaleMessage` under `plugins.<pluginId>` for supported locales only) in the registry; verify with registry tests that host keys are unchanged after merging a catalog containing `errors.NOT_FOUND` and that unsupported locales are ignored
- [x] 6.3 Provide `t` (prefixing `plugins.<pluginId>.`, `en` fallback, key as last resort) and the reactive `locale` in each plugin's runtime context in `panel-plugin-loader.ts`; verify with `panel-plugin-loader.spec.ts` that two plugins resolve the same relative key to their own text and that a locale switch updates `t` output
- [x] 6.4 Pass `pluginCode` from problem responses into `PluginApiError` in `panel-plugin-api.ts`; verify with `panel-plugin-api.spec.ts` for a `409 PLUGIN_REJECTED` response
- [x] 6.5 Add a `fallback` render function and a `failed` emit to `PluginBoundary`; verify with a component test that a throwing child renders the fallback and emits `failed` once
- [x] 6.6 Run `pnpm exec turbo run lint typecheck test --filter=@abinest/panel`

## 7. Panel composer actions, handler and card chip

- [x] 7.1 Add an `actions` prop to `RichMessageField` that renders one quaternary circle tiny button per action after the attach control in the format row, with the translated label as aria-label and tooltip, disabled with the field, and hidden in edit mode; verify with a component test for order, disabled state, edit-mode hiding, and no extra markup when the list is empty
- [x] 7.2 Add a `pluginEmbed` atom node to the `RichMessageField` editor that serializes to `<plugin:{id}>`, parses stored plugin tokens back into chips labelled `[kind]` from the message's `embeds` (or `[plugin]`), keeps typed `<plugin:…>` text escaped, and is inserted through an exposed method at the caret or the end of the draft; verify with editor unit tests for serialize, parse round trip on edit, typed text escaping, and insertion position
- [x] 7.3 In `MessageComposer`, select committed actions for the room kind and host one `NModal` (card preset, translated title, not mask-closable) that mounts the dialog component in a `PluginBoundary` with `roomId` and `roomKind`, closes on X, Escape, the component's `close` emit, boundary `failed`, and `roomId` change, and on `insert` closes and inserts the chip (ignoring and logging an id that breaks the token id grammar); verify with component tests for open, each close path, room switch, insert with draft preserved, and invalid insert
- [x] 7.4 Confirm `ThreadComposer` passes no actions; verify with a component test that the thread reply composer renders no action buttons while an action is registered
- [x] 7.5 Run `pnpm exec turbo run lint typecheck test --filter=@abinest/panel`
- [x] 7.6 Replace the host dialog with a plugin-owned handler in the panel SDK types (supersedes the dialog parts of 5.1): remove `PanelComposerDialogProps`, `PanelComposerDialogEmits`, `PanelComposerDialogComponent` and `dialog` from `PanelComposerAction`; add `onActivate(activation)` where `PanelComposerActivation` is the plugin runtime context plus `roomId`, `roomKind`, `insert(embedId): boolean` and `signal: AbortSignal`; update the SDK type test and the changeset; verify with `pnpm --filter @abinest/plugin-sdk-panel typecheck test`
- [x] 7.7 Update `createSetupRegistrations` validation (supersedes the dialog parts of 6.1) to require an `onActivate` function instead of a dialog title and component; verify with `panel-plugin-registry.spec.ts` cases for a missing or non-function `onActivate`
- [x] 7.8 Rework `MessageComposer` (supersedes 7.3): remove the `NModal` and `PluginBoundary` host; on action activation call `onActivate` with the entry context, `roomId`, `roomKind`, an `insert` that validates the id and inserts the chip (false and logged for a bad id or an aborted signal) and an `AbortSignal` aborted on `roomId` change and unmount; log a thrown or rejected handler; verify with component tests for the call arguments, disabled control not calling, insert with draft preserved, invalid insert, abort on room switch and on unmount, and a throwing and a rejecting handler
- [x] 7.9 Run `pnpm exec turbo run lint typecheck test --filter=@abinest/plugin-sdk-panel --filter=@abinest/panel`

## 8. Panel embed rendering and live data

- [x] 8.1 Add a per-room embed data store that applies `plugin.embed.updated` events for the open room by `embedId`, exposes reactive `data` (null until the first event), and clears on room change; verify with unit tests for apply, other-room events ignored, and reset
- [x] 8.2 Render plugin tokens in `MessageBody` as a block at the token position: a matching committed renderer in a `PluginBoundary` with `embedId`, `roomId`, `kind`, `embedRef` and the store's `data`, otherwise (or on failure) the inert `[kind]` chip, with the surrounding text rendered as before; keep author, time, quote banner and attachments unchanged; verify with component tests for a match, text before and after the card, no renderer, renderer throw (chip, console log, other cards unaffected), and a token missing from `embeds`
- [x] 8.3 Keep renderer instances mounted across `message.updated` cache replacement and event `data` changes; verify with a component test that two messages holding the same token both receive new `data` on one event without remounting
- [x] 8.4 Run `pnpm exec turbo run lint typecheck test --filter=@abinest/panel`

## 9. Room people lookup and host user chip

- [ ] 9.1 Add a `roomPeopleQuerySchema` (`ids`: 1 to 50 distinct non-empty ids) and response schema reusing the author public fields in contracts; verify with contracts unit tests for 0, 50, 51 and duplicate ids
- [ ] 9.2 Add `GET /api/v1/rooms/:id/people` that checks the caller with `loadVisibleRoom` and returns only ids that can see the room, using one Prisma `findMany` per visibility rule, and add the matching `bruno/rooms/` request; verify with API tests for members resolved, former member omitted, unknown id omitted, hidden room `404 ROOM_NOT_FOUND`, `422` on 51 ids, and `401`
- [ ] 9.3 Add the panel `roomsApi.people` client and a batching composable that merges ids requested in the same tick per room into one query; verify with a unit test that ten chips produce one request
- [ ] 9.4 Add the host user chip component (`PersonHotspot` for resolved people, translated "Unknown user" otherwise), provide it through the plugin runtime context, and export `UserChip` from the panel SDK; verify with component tests for a resolved member, an omitted id and a failed lookup, and run `pnpm exec turbo run lint typecheck test --filter=@abinest/panel --filter=@abinest/plugin-sdk-panel`

## 10. Integration and docs

- [ ] 10.1 Add an API e2e test with a fixture plugin that registers a `room`-scoped `POST` route which creates an embed and returns its id, and an `embed`-scoped `POST` route which publishes data; verify a participant posts a message holding the token and gets it back with `embeds`, a post of that token in another room gets `422 EMBED_INVALID`, a subscriber receives `plugin.embed.updated` with the published `data`, and a non-member calling the embed route gets `404 ROOM_NOT_FOUND`
- [ ] 10.2 Run `pnpm exec turbo run lint typecheck test build` for the whole workspace and confirm `hello` still starts in the workspace (unversioned host) and list the plugins whose `engines.sdk` must move to `^0.2.0` at release
- [ ] 10.3 Update `abinest/docs` plugin SDK pages, or open an issue there listing them: server context (`embeds.create`, `embeds.publish`, `escapeMessageText`), routes (`scope` `room` / `embed`, `roomKinds`, `req.room`, `req.embed`, `PluginHttpError`), embeds (the `<plugin:id>` token, one room per embed, `EMBED_INVALID`), panel registrations (composer actions and `insert`, embed renderers), panel i18n (`ctx.i18n.register`, `usePluginI18n`), the `UserChip` component, and the note that published `data` is visible to every room subscriber
