# Spec Delta

## REMOVED Requirements

### Requirement: Plugin publishes an event to its own plugin room
**Reason**: Plugins no longer get a default room publish. They register channels and publish to channel instances.
**Migration**: Register `app.realtime.registerChannel({ name, scope: "room", roomKinds: ["PLUGIN"] })` and call `app.realtime.publish({ channel: name, roomId, event, data })` (`plugin-realtime-channels`).

### Requirement: Publish accepts only the calling plugin's own plugin rooms
**Reason**: Ownership is checked when a user subscribes, not on publish. A room-scoped channel denies a `PLUGIN` room of another plugin.
**Migration**: Declare `roomKinds: ["PLUGIN"]` on the room-scoped channel (`plugin-realtime-channels`, room-scoped subscriptions).

### Requirement: Publish validates the event name
**Reason**: The same event name rule moves to channel publish.
**Migration**: None; names valid before stay valid (`plugin-realtime-channels`, publish validation).

### Requirement: Publish data is a small unstored JSON object
**Reason**: The unstored, unreplayed data rule moves to channel publish, with a 65536-byte limit.
**Migration**: None; data valid before stays valid (`plugin-realtime-channels`, publish validation).

### Requirement: Publish follows room visibility and changes nothing else
**Reason**: Delivery now follows channel subscriptions. Room-scoped channels check room visibility when a user subscribes and are revoked with the room.
**Migration**: Use a room-scoped channel (`plugin-realtime-channels`).

### Requirement: Panel plugins listen for their room events
**Reason**: Panel code listens through a channel handle instead of a room listener.
**Migration**: Replace `realtime.on(roomId, event, handler)` with `realtime.channel(name, { roomId }).on(event, handler)`.

### Requirement: Panel listeners are removed with their component
**Reason**: Handles are released with their Vue effect scope or `release()`.
**Migration**: Use the channel handle (`plugin-realtime-channels`, release requirement).

### Requirement: Panel signals plugins after a reconnect resubscribes the room
**Reason**: Each channel handle renews its own subscription and signals every acknowledgement.
**Migration**: Replace `realtime.onReconnect(roomId, handler)` with `realtime.channel(name, { roomId }).onReconnect(handler)`.

### Requirement: A failing panel listener is isolated
**Reason**: The same isolation applies to channel handle handlers.
**Migration**: None (`plugin-realtime-channels`, channel handles deliver matching events).
