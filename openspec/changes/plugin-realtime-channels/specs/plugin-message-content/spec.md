# Spec Delta

## MODIFIED Requirements

### Requirement: Message stream renders cards at the token position
For a plugin token whose embed is in the message's `embeds` and matches a committed renderer, the message stream MUST render that renderer as a block at the token's position, and the text around the token MUST render as it would without the token. The component MUST receive props `embedId`, `roomId`, `kind` and `embedRef` (named so because `ref` is reserved by Vue). The host MUST NOT pass live data to the component; a card that needs live data opens a plugin realtime channel itself. Author, time, quote banner and attachments MUST render as for any message.

#### Scenario: Card inside member text
- **WHEN** the stream shows a message `Where should we eat? <plugin:cm3x>` and `poll-plugin` has a renderer for kind `poll`
- **THEN** the row shows the text `Where should we eat?` followed by the plugin component with `embedId` `cm3x` and `embedRef` `p_81`

#### Scenario: Live data reaches every copy
- **WHEN** two messages in the open room both hold `<plugin:cm3x>`, both card components open `realtime.channel("cards", { roomId })` and the plugin publishes to that instance
- **THEN** both components receive the event through one shared subscription without remounting

#### Scenario: No host data prop
- **WHEN** the stream renders a card for embed `cm3x`
- **THEN** the component receives no `data` prop

## REMOVED Requirements

### Requirement: Plugin publishes live embed data to the room
**Reason**: Plugins no longer get a default publish. Live card data goes through a plugin-registered channel, so the plugin decides its shape and who receives it.
**Migration**: Register a room-scoped channel such as `app.realtime.registerChannel({ name: "cards", scope: "room", roomKinds: ["CHAT", "GROUP"] })`, publish with `app.realtime.publish({ channel: "cards", roomId, event, data: { embedId, ... } })`, and in the renderer open `realtime.channel("cards", { roomId })` and filter by `embedId`.
