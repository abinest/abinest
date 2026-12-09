# plugin-room-events Specification

## Purpose

Lets a plugin push live, unstored events to the people viewing one of its own `PLUGIN` rooms, and lets the plugin's panel code listen for those events and resync after a reconnect.

## Requirements

### Requirement: Plugin publishes an event to its own plugin room
A running plugin MUST be able to call `realtime.publish({ roomId, event, data })` through the server SDK. When the call is accepted, every authorized connection subscribed to that room MUST receive one `plugin.event` event `{ type, roomId, pluginId, event, data }`, where `pluginId` is the calling plugin. The call MUST resolve only after the host has handed the event to the realtime fan-out.

#### Scenario: Viewers receive the event
- **WHEN** `board-plugin` publishes event `card.moved` with data `{ "cardId": "c1", "column": "done" }` to its `board` room `r5` while user A is subscribed to `r5`
- **THEN** user A receives one `plugin.event` with `roomId` `r5`, `pluginId` `board-plugin`, `event` `card.moved` and that `data`

#### Scenario: Viewer outside the room
- **WHEN** `board-plugin` publishes to room `r5` and user B is subscribed to another room
- **THEN** user B receives no `plugin.event` for that publish

### Requirement: Publish accepts only the calling plugin's own plugin rooms
The host MUST reject a publish, and MUST deliver nothing, when no room has that `roomId`, when the room kind is not `PLUGIN`, or when the room's `pluginId` is not the calling plugin. A rejected publish MUST reject the SDK call with an error message and MUST NOT change any stored data.

#### Scenario: Chat room is rejected
- **WHEN** `board-plugin` publishes to a `CHAT` room
- **THEN** the call rejects and no `plugin.event` is delivered

#### Scenario: Another plugin's room is rejected
- **WHEN** `board-plugin` publishes to a `PLUGIN` room whose `pluginId` is `kanban-plugin`
- **THEN** the call rejects and no `plugin.event` is delivered

#### Scenario: Unknown room is rejected
- **WHEN** a plugin publishes to a `roomId` that matches no room
- **THEN** the call rejects and no `plugin.event` is delivered

### Requirement: Publish validates the event name
`event` MUST be a string of 1 to 64 characters matching `^[a-z][a-z0-9-]*(\.[a-z][a-z0-9-]*)*$`. Any other value MUST reject the publish, and nothing MUST be delivered.

#### Scenario: Dotted name is accepted
- **WHEN** a plugin publishes event `card.moved` to its own plugin room
- **THEN** the publish is accepted

#### Scenario: Invalid names are rejected
- **WHEN** a plugin publishes event `Card.Moved`, `card..moved`, `.moved`, an empty string, or a 65-character name
- **THEN** the call rejects and no `plugin.event` is delivered

### Requirement: Publish data is a small unstored JSON object
`data` MUST be a JSON object whose UTF-8 JSON serialization is at most 4096 bytes, the same limit as embed data. Any other value MUST reject the publish. The host MUST NOT store `data` and MUST NOT replay it to connections that subscribe later or reconnect.

#### Scenario: Oversized data is rejected
- **WHEN** a plugin publishes data that serializes to 5000 bytes
- **THEN** the call rejects and no `plugin.event` is delivered

#### Scenario: Non-object data is rejected
- **WHEN** a plugin publishes `data` that is an array, a string or null
- **THEN** the call rejects and no `plugin.event` is delivered

#### Scenario: Late subscriber gets no replay
- **WHEN** user A subscribes to room `r5` after `board-plugin` published an event there
- **THEN** user A does not receive that earlier event

### Requirement: Publish follows room visibility and changes nothing else
Only connections that passed the room subscription check MUST receive the event, so a room hidden by a disabled plugin or lost membership delivers nothing to those users. A publish MUST NOT emit `message.created`, `message.updated`, `room.unread.updated` or `directory.changed`, and MUST NOT change any room or message. An archived plugin room MUST NOT reject a publish.

#### Scenario: Non-member cannot listen
- **WHEN** a user who is not a member of the room's project tries to subscribe to room `r5`
- **THEN** the subscription is rejected with `ROOM_NOT_FOUND` and that user receives no `plugin.event` for `r5`

#### Scenario: No side events
- **WHEN** `board-plugin` publishes to its room `r5`
- **THEN** no unread, directory or message event is emitted and `r5` is unchanged

#### Scenario: Archived room still receives events
- **WHEN** `board-plugin` publishes to its archived room `r5` while user A is subscribed
- **THEN** user A receives the `plugin.event`

### Requirement: Panel plugins listen for their room events
The panel plugin runtime context MUST provide `realtime.on(roomId, event, handler)`. The panel MUST call `handler` with `data` for each received `plugin.event` whose `pluginId` is that plugin and whose `roomId` and `event` match. Events of other plugins, other rooms and other names MUST NOT reach that handler.

#### Scenario: Matching event reaches the listener
- **WHEN** a `board-plugin` component listens for `card.moved` in room `r5` and the panel receives that event from `board-plugin` for `r5`
- **THEN** the handler is called once with that event's `data`

#### Scenario: Other plugin's event is filtered out
- **WHEN** the panel receives a `plugin.event` with `pluginId` `kanban-plugin`, room `r5` and event `card.moved`
- **THEN** no `board-plugin` handler is called

### Requirement: Panel listeners are removed with their component
`realtime.on` and `realtime.onReconnect` MUST each return a function that removes that listener. A listener registered while a Vue effect scope is active MUST be removed when that scope is disposed, for example when its component unmounts.

#### Scenario: Unmount removes the listener
- **WHEN** a board component that listens for `card.moved` unmounts and the event then arrives
- **THEN** its handler is not called

#### Scenario: Manual removal
- **WHEN** a plugin calls the function returned by `realtime.on` and the event then arrives
- **THEN** that handler is not called

### Requirement: Panel signals plugins after a reconnect resubscribes the room
The runtime context MUST provide `realtime.onReconnect(roomId, handler)`. After every successful socket connect, including the first, the panel MUST call `handler` once the active room equals `roomId` and the server has acknowledged that room's subscription. It MUST NOT call it when that subscription is rejected or when the active room is another room.

#### Scenario: Board resyncs after reconnect
- **WHEN** the socket reconnects while room `r5` is open and its subscription is acknowledged
- **THEN** each `onReconnect` handler registered for `r5` is called once

#### Scenario: Rejected subscription does not signal
- **WHEN** the socket reconnects while room `r5` is open and the subscription is rejected with `ROOM_NOT_FOUND`
- **THEN** no `onReconnect` handler for `r5` is called

#### Scenario: Other room is not signalled
- **WHEN** the socket reconnects while room `r7` is open
- **THEN** handlers registered for `r5` are not called

### Requirement: A failing panel listener is isolated
A handler that throws or returns a rejected promise MUST be logged by the host. It MUST NOT stop other listeners or the host's own handling of the same event.

#### Scenario: Throwing handler
- **WHEN** one `board-plugin` handler for `card.moved` throws and a second handler listens for the same event
- **THEN** the error is logged and the second handler is still called
