# plugin-realtime-channels Specification

## Purpose

Lets a plugin register its own realtime channels, decide who may subscribe to each channel instance, and push unstored events to those subscribers, while the host keeps room visibility and plugin availability authoritative.

## Requirements

### Requirement: Plugin registers realtime channels during start
`app.realtime.registerChannel({ name, scope?, roomKinds?, authorize? })` MUST be callable only during `start`. `name` MUST match `^[a-z][a-z0-9-]{0,31}$` and MUST be unique within the plugin. `scope` MAY be `room`. `roomKinds` MUST be a non-empty list of distinct room kinds and MUST only be given with a scope. A channel without a scope MUST have `authorize`. Any violation MUST fail `start`.

#### Scenario: Valid channels are registered
- **WHEN** a plugin registers `cards` with `scope` `room` and `session` with an `authorize` function during `start`
- **THEN** the plugin is running and both channels accept subscriptions

#### Scenario: Duplicate name fails start
- **WHEN** a plugin registers two channels named `cards` during `start`
- **THEN** the plugin is not running and has no channels

#### Scenario: Unscoped channel without authorize fails start
- **WHEN** a plugin registers `session` with neither `scope` nor `authorize`
- **THEN** the plugin is not running and has no channels

#### Scenario: Room kinds without a scope fail start
- **WHEN** a plugin registers `session` with `roomKinds` `["PLUGIN"]`, an `authorize` function and no `scope`
- **THEN** the plugin is not running and has no channels

#### Scenario: Two plugins share a name
- **WHEN** plugins `poll-plugin` and `vote-plugin` each register a channel named `cards`
- **THEN** both start and each channel belongs only to its own plugin

### Requirement: Channel instances are addressed by room and key
A target is `{ roomId?, key? }`. For `scope: "room"` it MUST have `roomId` and MAY have `key`. Without a scope it MUST have `key` and MUST NOT have `roomId`. `key` MUST match `^[A-Za-z0-9_-]{1,128}$`. Each distinct plugin, channel name, `roomId` and `key` is a separate instance. A target that breaks these rules MUST reject a publish, kick or close and MUST deny a subscription.

#### Scenario: Two sessions in one room are separate
- **WHEN** user A subscribes to `session` with `{ roomId: "r1", key: "s1" }` and the plugin publishes to `{ roomId: "r1", key: "s2" }`
- **THEN** user A receives nothing for that publish

#### Scenario: Room id on an unscoped channel is rejected
- **WHEN** a plugin publishes to an unscoped channel with `{ roomId: "r1", key: "s1" }`
- **THEN** the call rejects and nothing is delivered

#### Scenario: Missing room id on a room-scoped channel is denied
- **WHEN** a user subscribes to a room-scoped channel with `{ key: "s1" }`
- **THEN** the subscription is denied

### Requirement: Subscribing needs a signed-in user and an available channel
A connection MUST be able to subscribe to a channel instance by plugin id, channel name and target. The host MUST refuse it as `unavailable` when the plugin is not running on that API process or has not registered that channel, and as `denied` when the connection has no signed-in user or the target is invalid. A refused subscription MUST NOT receive any event of that instance.

#### Scenario: Plugin not running
- **WHEN** a user subscribes to a channel of a plugin that is disabled
- **THEN** the subscription is refused as `unavailable` and `authorize` is not called

#### Scenario: Unknown channel
- **WHEN** a user subscribes to channel `nope` that the running plugin never registered
- **THEN** the subscription is refused as `unavailable`

### Requirement: Room-scoped subscriptions follow room visibility
For `scope: "room"` the host MUST deny the subscription when the user cannot subscribe to the room itself, when `roomKinds` is set and lacks the room's kind, or when the room is a `PLUGIN` room of another plugin. These checks MUST run before `authorize`. A user who loses access to the room between the check and the join MUST NOT stay subscribed.

#### Scenario: Room the user cannot see
- **WHEN** a user who is not a member of room `r1`'s project subscribes to `cards` with `{ roomId: "r1" }`
- **THEN** the subscription is denied and `authorize` is not called

#### Scenario: Room kind outside roomKinds
- **WHEN** a channel declares `roomKinds` `["PLUGIN"]` and a user subscribes with the id of a visible `CHAT` room
- **THEN** the subscription is denied

#### Scenario: Another plugin's room
- **WHEN** `poker-plugin` declares `roomKinds` `["PLUGIN"]` and a user subscribes with the id of a visible `PLUGIN` room owned by `board-plugin`
- **THEN** the subscription is denied

#### Scenario: Visible room without authorize
- **WHEN** a member of room `r1` subscribes to `cards`, which has `scope` `room` and no `authorize`
- **THEN** the subscription is granted

### Requirement: The plugin's authorize decides last
When a channel has `authorize`, the host MUST call it in the plugin's worker after its own checks pass, with the user, the `key` or null, and for a room-scoped channel the room as the host resolved it. Only the result `true` MUST grant the subscription. Any other result, a throw, a rejection or no answer within the plugin invocation timeout MUST deny it.

#### Scenario: Invited participant
- **WHEN** `authorize` returns `true` for user A and key `s1`
- **THEN** user A's subscription is granted

#### Scenario: Truthy value is not enough
- **WHEN** `authorize` returns `"yes"`
- **THEN** the subscription is denied

#### Scenario: Authorize throws
- **WHEN** `authorize` throws an error
- **THEN** the subscription is denied and the plugin keeps running

#### Scenario: Authorize does not answer
- **WHEN** `authorize` does not settle within the plugin invocation timeout
- **THEN** the subscription is denied

### Requirement: Plugin publishes to a channel instance
`app.realtime.publish({ channel, roomId?, key?, event, data })` MUST deliver one `plugin.channel.event` `{ type, pluginId, channel, roomId, key, event, data }` to every connection subscribed to that instance on any API process and to no other connection. A missing `roomId` or `key` MUST be `null` in the event. The call MUST resolve once the event is handed to the realtime fan-out, also when nobody is subscribed.

#### Scenario: Subscribers receive the event
- **WHEN** users A and B are subscribed to `cards` with `{ roomId: "r1" }` and the plugin publishes `card.moved` with `{ "id": "c1" }` there
- **THEN** each of them receives one `plugin.channel.event` with `roomId` `r1`, `key` null, `event` `card.moved` and that `data`

#### Scenario: Nobody subscribed
- **WHEN** a plugin publishes to an instance that has no subscribers
- **THEN** the call resolves and nothing is delivered

### Requirement: Publish validates its input and stores nothing
The publish MUST reject and deliver nothing when the calling plugin has not registered `channel`, the target breaks the addressing rules, `event` is not 1 to 64 characters matching `^[a-z][a-z0-9-]*(\.[a-z][a-z0-9-]*)*$`, or `data` is not a JSON object whose UTF-8 JSON serialization is at most 65536 bytes. The host MUST NOT store `data` or replay it to later subscriptions.

#### Scenario: Unregistered channel
- **WHEN** a plugin publishes to channel `other` that it never registered
- **THEN** the call rejects and nothing is delivered

#### Scenario: Oversized data
- **WHEN** a plugin publishes data that serializes to 70000 bytes
- **THEN** the call rejects and nothing is delivered

#### Scenario: Invalid event name
- **WHEN** a plugin publishes the event `Card:Moved`
- **THEN** the call rejects and nothing is delivered

#### Scenario: No replay
- **WHEN** a plugin publishes to an instance and user A subscribes to it afterwards
- **THEN** user A does not receive the earlier event

### Requirement: Plugin kicks a user from a channel instance
`app.realtime.kick({ channel, roomId?, key?, userId })` MUST remove every connection of that user from that instance on all API processes and MUST send each one `plugin.channel.ended` with reason `kicked`. Other subscribers MUST stay subscribed. The call MUST reject for an unregistered channel or an invalid target and MUST resolve when the user was not subscribed. A later subscription by that user MUST go through the normal checks.

#### Scenario: Participant is removed
- **WHEN** users A and B are subscribed to `session` `s1` and the plugin kicks user B
- **THEN** user B receives `plugin.channel.ended` with reason `kicked` and no further events of `s1`, and user A still receives them

#### Scenario: Kicked user subscribes again
- **WHEN** a kicked user subscribes to the same instance and `authorize` returns `false`
- **THEN** the subscription is denied

### Requirement: Plugin closes a channel instance
`app.realtime.close({ channel, roomId?, key? })` MUST remove every connection from that instance on all API processes and MUST send each one `plugin.channel.ended` with reason `closed`. The call MUST reject for an unregistered channel or an invalid target. Closing MUST NOT block later subscriptions; they go through the normal checks.

#### Scenario: Session ends
- **WHEN** users A and B are subscribed to `session` `s1` and the plugin closes it
- **THEN** both receive `plugin.channel.ended` with reason `closed` and no further events of `s1`

### Requirement: Losing a room revokes its room-scoped channels
Whenever the host removes a user's connections from a room's realtime subscription because the user lost access to the room, it MUST also remove them from every room-scoped plugin channel instance of that room, of every plugin and every key, and MUST send each removed connection `plugin.channel.ended` with reason `revoked`. Unscoped channels MUST NOT be affected.

#### Scenario: Removed from a group
- **WHEN** user B is subscribed to `cards` with `{ roomId: "g1" }` and to `session` with `{ roomId: "g1", key: "s1" }`, and is removed from group `g1`
- **THEN** user B receives `plugin.channel.ended` with reason `revoked` for both instances and no further events of either

#### Scenario: Unscoped channel stays
- **WHEN** user B is also subscribed to an unscoped channel and is removed from group `g1`
- **THEN** user B stays subscribed to the unscoped channel

### Requirement: A stopped plugin ends its channels on that process
When a plugin's worker stops on an API process for any reason, the host MUST drop that plugin's channel registrations on that process, MUST remove every connection on that process from all instances of the plugin's channels, and MUST send each one `plugin.channel.ended` with reason `unavailable`. Connections on other API processes MUST NOT be affected.

#### Scenario: Admin disables the plugin
- **WHEN** user A is subscribed to two channels of `poker-plugin` and an admin disables the plugin
- **THEN** user A receives `plugin.channel.ended` with reason `unavailable` for both and no further events

#### Scenario: Worker crashes
- **WHEN** the worker of `poker-plugin` exits with an error
- **THEN** its subscribers on that API process receive reason `unavailable` and new subscriptions there are refused as `unavailable`

### Requirement: Panel plugins open channel handles
The panel plugin runtime context MUST provide `realtime.channel(name, target)`. It MUST return a handle with a reactive `status` (`joining`, `joined`, `denied`, `kicked`, `closed`, `revoked` or `unavailable`), `on`, `onReconnect` and `release`. A handle MUST address only the calling plugin's channels. Handles of one plugin with the same name and target MUST share one server subscription.

#### Scenario: Cards share a subscription
- **WHEN** twelve card components of `poll-plugin` each open `realtime.channel("cards", { roomId: "r1" })`
- **THEN** the panel sends one `plugin.channel.subscribe` and every handle's `status` becomes `joined` after the acknowledgement

#### Scenario: Denied subscription
- **WHEN** the host refuses a subscription as `denied`
- **THEN** every handle of that subscription has `status` `denied` and receives no events

#### Scenario: Unavailable subscription
- **WHEN** the host refuses a subscription as `unavailable`
- **THEN** every handle of that subscription has `status` `unavailable`

### Requirement: Channel handles deliver matching events
`on(event, handler)` MUST call `handler` with `data` for each `plugin.channel.event` whose plugin, channel name, `roomId`, `key` and `event` match the handle, and MUST return a function that removes the handler. Events of other plugins, channels, targets or names MUST NOT reach it. A handler that throws or rejects MUST be logged and MUST NOT stop other handlers or the host's own event handling.

#### Scenario: Matching event
- **WHEN** a handle for `session` `{ roomId: "r1", key: "s1" }` listens for `vote.cast` and that event arrives for that target
- **THEN** the handler runs once with the event's `data`

#### Scenario: Other target
- **WHEN** the same `vote.cast` arrives for key `s2`
- **THEN** the handler does not run

#### Scenario: Failing handler
- **WHEN** one of two handlers for the same event throws
- **THEN** the error is logged and the other handler still runs

### Requirement: Channel subscriptions are released with their last handle
`release()` MUST stop a handle's handlers. A handle opened while a Vue effect scope is active MUST be released when that scope is disposed. When the last handle of a subscription is released, the panel MUST send `plugin.channel.unsubscribe`, and the host MUST stop delivering that instance's events to the connection.

#### Scenario: Component unmounts
- **WHEN** the only component holding a `cards` handle for room `r1` unmounts
- **THEN** the panel unsubscribes from that instance

#### Scenario: Another handle remains
- **WHEN** one of two components holding the same handle unmounts
- **THEN** the subscription stays and the remaining handle keeps receiving events

### Requirement: Panel renews subscriptions after a reconnect
While the socket is disconnected, handles with `status` `joined` MUST show `joining`. After every socket connect the panel MUST subscribe again every subscription with `status` `joining`. Each `onReconnect` handler MUST run every time the host acknowledges its subscription, including the first acknowledgement, and MUST NOT run when the subscription is refused.

#### Scenario: Reconnect resyncs
- **WHEN** the socket reconnects and the host acknowledges a `session` subscription again
- **THEN** its `status` returns to `joined` and every `onReconnect` handler of that subscription runs once

#### Scenario: First acknowledgement
- **WHEN** a component opens a handle, registers `onReconnect` and the first acknowledgement arrives
- **THEN** the `onReconnect` handler runs once

#### Scenario: Refused after reconnect
- **WHEN** the socket reconnects and `authorize` now returns `false`
- **THEN** the `status` becomes `denied` and `onReconnect` does not run

### Requirement: Ended subscriptions report their reason
On `plugin.channel.ended` for a subscription, the panel MUST set every handle's `status` to the event's reason, MUST NOT deliver further events to those handles, and MUST NOT subscribe that instance again by itself. A new subscription MUST start only when a component opens a new handle after every earlier handle of that subscription was released.

#### Scenario: Session closed
- **WHEN** the panel receives `plugin.channel.ended` with reason `closed` for `session` `s1`
- **THEN** every handle of that subscription has `status` `closed`, and a later reconnect does not subscribe it again
