# plugin-message-content Specification

## Purpose

Lets a plugin register an interactive card (an embed) for a room, lets members place that card inside the text of their own messages with a `plugin` inline token, keeps every displayed copy of the card live through a room event, and has the panel render the card with the plugin's own component while every other surface shows a short text label. The plugin keeps the card's state in its own storage; the host stores only which plugin, kind, ref and room a card belongs to.

## Requirements

### Requirement: Host stores plugin embeds in their own table
The Prisma schema MUST gain a model `PluginEmbed` mapped to table `plugin_embeds` with these fields:
- `id`: string, `@id @default(cuid())`
- `pluginId`: string, required
- `kind`: string, required
- `ref`: string, required
- `roomId`: string, required
- `createdAt`: datetime, `@default(now())`

`roomId` MUST be a relation to `Room` with `onDelete: Cascade`. The model MUST have a unique constraint on `(pluginId, kind, ref)` and an index on `roomId`. It MUST NOT have a relation to `PluginInstall` or to `Message`, and it MUST NOT have a data or state column. Columns MUST use the same camelCase names as the fields, like the existing tables. The `Message` model MUST NOT change.

#### Scenario: Schema has the embed model
- **WHEN** the Prisma schema for this change is generated
- **THEN** `PluginEmbed` exists with `id`, `pluginId`, `kind`, `ref`, `roomId` and `createdAt`, a unique `(pluginId, kind, ref)`, an index on `roomId`, and a cascading relation to `Room` only

#### Scenario: Messages table is unchanged
- **WHEN** the migration for this change is generated
- **THEN** it creates `plugin_embeds` with its unique constraint, index and foreign key, and contains no statement for `messages`

#### Scenario: Uninstall keeps embeds
- **WHEN** plugin `poll-plugin` is uninstalled
- **THEN** its `plugin_embeds` rows remain

### Requirement: Embed migration is create-only with no backfill
The `plugin_embeds` table MUST be added only through the API create-only migration script, and the migration MUST NOT be hand-edited. The migration MUST NOT contain data SQL. No existing message MUST be rewritten.

#### Scenario: Existing data untouched
- **WHEN** the migration is applied to a database that already has messages
- **THEN** no message row changes and `plugin_embeds` is empty

### Requirement: Plugin creates an embed for a room
A running plugin MUST be able to create an embed through the server SDK with `roomId`, `kind` and `ref`, and MUST receive the new embed `id`. `kind` MUST match `^[a-z][a-z0-9-]{0,31}$`. `ref` MUST be 1 to 128 characters from `A-Z`, `a-z`, `0-9`, `_` and `-`. The host MUST store the calling plugin's id as `pluginId`. The create MUST be rejected with no row stored when the room does not exist, its kind is not `CHAT` or `GROUP`, it is archived, `kind` or `ref` breaks the grammar, or the plugin already has an embed with the same `kind` and `ref`.

#### Scenario: Create for a chat room
- **WHEN** plugin `poll-plugin` creates an embed with room `r1` (a non-archived `CHAT` room), kind `poll` and ref `p_81`
- **THEN** one `plugin_embeds` row is stored with `pluginId` `poll-plugin`, kind `poll`, ref `p_81`, room `r1`, and the call resolves with its `id`

#### Scenario: Private room is rejected
- **WHEN** a plugin creates an embed for a `PRIVATE` room
- **THEN** the call rejects and no row is stored

#### Scenario: Duplicate ref is rejected
- **WHEN** plugin `poll-plugin` creates a second embed with kind `poll` and ref `p_81`
- **THEN** the call rejects and only the first row exists

#### Scenario: Same ref in another plugin
- **WHEN** plugins `poll-plugin` and `vote-plugin` each create an embed with kind `poll` and ref `p_81`
- **THEN** both rows are stored with different ids

### Requirement: Plugin token grammar
The inline token kind `plugin` MUST reference an embed as `<plugin:{embedId}>`, where `embedId` follows the shared inline token id grammar. A plugin token MUST be recognized under the same rules as other inline tokens: not inside code, not when escaped, and not when typed as text in the composer.

#### Scenario: Token in text
- **WHEN** a stored body is `Where should we eat? <plugin:cm3x>`
- **THEN** the body holds one token of kind `plugin` with id `cm3x`

### Requirement: Message writes validate plugin tokens
A message create or patch, from a member or a plugin, MUST be rejected with `422` and `EMBED_INVALID` when a plugin token outside code references an id that has no `plugin_embeds` row, or a row whose `roomId` is not the message's room. A rejected write MUST persist nothing. Writes whose body holds no plugin token MUST behave as before this change.

#### Scenario: Valid token in the same room
- **WHEN** a participant of `CHAT` room `r1` posts `Lunch? <plugin:cm3x>` and embed `cm3x` belongs to `r1`
- **THEN** the message is stored with that body

#### Scenario: Token from another room
- **WHEN** a participant of room `r2` posts `<plugin:cm3x>` and embed `cm3x` belongs to room `r1`
- **THEN** the system responds with `422` and `EMBED_INVALID` and no message is stored

#### Scenario: Unknown embed id
- **WHEN** a member posts `<plugin:nope>` and no embed `nope` exists
- **THEN** the system responds with `422` and `EMBED_INVALID`

#### Scenario: Patch adds an invalid token
- **WHEN** a member patches their message in room `r2` to include `<plugin:cm3x>` from room `r1`
- **THEN** the patch is rejected with `422` and `EMBED_INVALID` and the stored body is unchanged

#### Scenario: Token inside code is not checked
- **WHEN** a member posts `` `<plugin:nope>` `` as inline code
- **THEN** the message is stored and no embed check applies

### Requirement: ErrorCode includes embed codes
`ErrorCode` in `@abinest/contracts` MUST include `EMBED_INVALID` with a default HTTP status of `422` and `EMBED_NOT_FOUND` with a default HTTP status of `404`.

#### Scenario: Default statuses
- **WHEN** a client maps `EMBED_INVALID` and `EMBED_NOT_FOUND` with the shared default status map
- **THEN** they map to `422` and `404`

### Requirement: Messages expose the embeds they reference
Every message returned by the room message list, the read by id, a create or patch response, and the `message.created` and `message.updated` events MUST include `embeds`. `embeds` MUST hold one entry `{ id, pluginId, kind, ref }` for each distinct embed id referenced by a plugin token outside code whose row exists and belongs to the message's room, in order of first appearance. A message with no such token MUST have an empty `embeds` list. Embeds for a page of messages MUST be loaded with one query, not one per message.

#### Scenario: Message with a card
- **WHEN** a member lists room `r1` and a message there has body `Lunch? <plugin:cm3x>`
- **THEN** that item's `embeds` is `[{ id: "cm3x", pluginId: "poll-plugin", kind: "poll", ref: "p_81" }]`

#### Scenario: Message without a card
- **WHEN** a member reads a message whose body has no plugin token
- **THEN** its `embeds` is an empty list

#### Scenario: Repeated token
- **WHEN** a body holds `<plugin:cm3x>` twice
- **THEN** `embeds` lists `cm3x` once

### Requirement: Plugin publishes live embed data to the room
A running plugin MUST be able to publish data for one of its embeds through the server SDK by `kind` and `ref`. `data` MUST be a JSON object whose UTF-8 JSON serialization is at most 4096 bytes. The host MUST NOT store `data`. The publish MUST be rejected when the plugin has no embed with that `kind` and `ref`, or when `data` breaks the rules. Otherwise every authorized connection subscribed to the embed's room MUST receive one `plugin.embed.updated` event `{ type, roomId, embedId, pluginId, kind, data }`. A publish MUST NOT emit `message.updated` or `room.unread.updated` and MUST NOT change any message.

#### Scenario: Viewers receive new data
- **WHEN** plugin `poll-plugin` publishes `{ "voterCount": 3 }` for kind `poll` ref `p_81` while user A is subscribed to its room `r1`
- **THEN** user A receives one `plugin.embed.updated` with `embedId` of that embed and that `data`

#### Scenario: Unknown ref is rejected
- **WHEN** a plugin publishes for a `kind` and `ref` it never created
- **THEN** the call rejects and no event is delivered

#### Scenario: Oversized data is rejected
- **WHEN** a plugin publishes data that serializes to 5000 bytes
- **THEN** the call rejects and no event is delivered

#### Scenario: Viewer outside the room
- **WHEN** a plugin publishes for an embed in room `r1` and user B is not subscribed to `r1`
- **THEN** user B receives no event

### Requirement: Panel plugins register embed renderers
During `setup` a panel plugin MAY register an embed renderer with a `kind` and a component. `kind` MUST match the embed kind grammar. One plugin MUST NOT register two renderers for the same `kind`. A renderer MUST apply only to embeds whose `pluginId` is the registering plugin and whose `kind` is that `kind`.

#### Scenario: Renderer is keyed by plugin and kind
- **WHEN** plugins `poll-plugin` and `vote-plugin` each register a renderer for kind `poll`
- **THEN** an embed with `pluginId` `poll-plugin` uses only the `poll-plugin` renderer

#### Scenario: Duplicate kind fails setup
- **WHEN** a plugin registers two renderers for kind `poll` during one `setup`
- **THEN** none of that plugin's registrations are kept

### Requirement: Message stream renders cards at the token position
For a plugin token whose embed is in the message's `embeds` and matches a committed renderer, the message stream MUST render that renderer as a block at the token's position, and the text around the token MUST render as it would without the token. The component MUST receive props `embedId`, `roomId`, `kind` and `embedRef` (named so because `ref` is reserved by Vue), and a reactive `data` that is null until the first `plugin.embed.updated` for that embed arrives while the room is open. Every rendered copy of the same embed in the open room MUST receive each new `data`, and a new `data` MUST NOT remount the component. Author, time, quote banner and attachments MUST render as for any message.

#### Scenario: Card inside member text
- **WHEN** the stream shows a message `Where should we eat? <plugin:cm3x>` and `poll-plugin` has a renderer for kind `poll`
- **THEN** the row shows the text `Where should we eat?` followed by the plugin component with `embedId` `cm3x` and `embedRef` `p_81`

#### Scenario: Live data reaches every copy
- **WHEN** two messages in the open room both hold `<plugin:cm3x>` and a `plugin.embed.updated` for `cm3x` arrives
- **THEN** both component instances receive the new `data` without remounting

### Requirement: Plugin tokens fall back to a text label
The message stream MUST render a plugin token as an inert chip labelled with the embed kind in brackets, for example `[poll]`, when the embed is not in `embeds` or no committed renderer matches, and MUST switch to that chip when the renderer throws during setup, render or a lifecycle hook. A renderer failure MUST be logged to the console and MUST NOT affect other rows or other cards in the same row. Previews (quote banners, thread rows, search results and notifications) MUST show a plugin token as `[kind]` when the embed is known and `[plugin]` otherwise.

#### Scenario: Plugin not loaded
- **WHEN** the panel shows a message with `<plugin:cm3x>` and `poll-plugin` has no loaded panel entry
- **THEN** the token shows as the chip `[poll]` and the rest of the body renders normally

#### Scenario: Renderer throws
- **WHEN** a renderer throws while rendering one card
- **THEN** that card shows `[poll]`, the error is logged and other cards and rows render normally

#### Scenario: Quote preview
- **WHEN** a member quotes the message `Lunch? <plugin:cm3x>`
- **THEN** the quote preview shows `Lunch? [poll]`
