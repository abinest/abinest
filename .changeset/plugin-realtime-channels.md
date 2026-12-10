---
"@abinest/contracts": minor
"@abinest/api": minor
"@abinest/panel": minor
"@abinest/plugin-sdk-server": minor
"@abinest/plugin-sdk-panel": minor
---

Plugins send live events through channels, each with its own rule for who may subscribe.

- A plugin declares a channel during `start` with `app.realtime.registerChannel({ name, scope?, roomKinds?, authorize? })`. With `scope: "room"` only users who can see the room may subscribe, and `authorize` may narrow that further. A channel without a scope requires `authorize`.
- `app.realtime.publish({ channel, roomId?, key?, event, data })` reaches the current subscribers of one channel instance. `data` is a JSON object of at most 65536 bytes. The host neither stores nor replays it.
- `app.realtime.kick({ channel, roomId?, key?, userId })` and `app.realtime.close({ channel, roomId?, key? })` end subscriptions. The host also ends them when a user is removed from the room and when the plugin stops.
- Panel code opens a channel with `usePluginContext().realtime.channel(name, { roomId?, key? })`. The handle has `status`, `on`, `onReconnect` and `release`; handles with the same name and target share one subscription.
- To send to a single user, pass the user id as `key` and register `authorize: ({ user, key }) => key === user.userId`.
- `@abinest/contracts` adds the `plugin.channel.event` and `plugin.channel.ended` realtime events and the channel subscribe, unsubscribe and acknowledgement schemas.
- No database migration.

**Breaking:** `app.embeds.publish(kind, ref, data)`, the `data` prop of embed renderers and the `plugin.embed.updated` event (with `PluginEmbedUpdatedEvent`, `embedDataSchema`, `EmbedData` and `EMBED_DATA_MAX_BYTES`) are removed. To keep cards live, publish to a room-scoped channel and open it from the card. Publishing now needs the `roomId` of the card, which the plugin receives when it calls `embeds.create`.

```ts
// server, in start
app.realtime.registerChannel({ name: "cards", scope: "room", roomKinds: ["CHAT", "GROUP"] });
// instead of app.embeds.publish("poll", ref, data)
await app.realtime.publish({ channel: "cards", roomId, event: "poll.updated", data: { ref, ...data } });

// card component, in setup
const cards = usePluginContext().realtime.channel("cards", { roomId: props.roomId });
cards.on("poll.updated", (data) => {
  if (data.ref === props.embedRef) apply(data);
});
// Events are not replayed, so load the state again after every acknowledgement. Load it once up
// front too: a refused subscription, such as a former group member's, is never acknowledged.
cards.onReconnect(() => refetch());
void refetch();
```
