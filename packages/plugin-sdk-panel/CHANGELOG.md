# @abinest/plugin-sdk-panel

## 0.2.0

### Minor Changes

- 2aaad1f: Panel plugins can read who is signed in.

  - `usePluginContext()` and the argument of a composer action's `onActivate` add `me()`, which returns `{ id, email, name, avatarUpdatedAt, role }`, or `null` once the session has ended. It is reactive inside a computed, watcher or template, and the context passed to `setup` does not have it.
  - `avatarUrl(user, size)` returns the avatar URL, at size `thumb` or `sm`, of the signed-in user or any user with an `id` and `avatarUpdatedAt`, or `null` when they have no avatar.
  - `@abinest/plugin-sdk-panel` exports the `PanelUser` and `PanelAvatarSize` types.
  - `role` only decides what to show. Plugin routes still authorize with `auth.user`.

- 610425f: Plugins send live events through channels, each with its own rule for who may subscribe.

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
  await app.realtime.publish({
    channel: "cards",
    roomId,
    event: "poll.updated",
    data: { ref, ...data },
  });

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

- 6c83136: Plugin rooms can be linked to with a URL query, such as `/rooms/<roomId>?issue=42`.

  - A room renderer receives a new `query` prop: the room's URL query as a read-only record of strings. It changes in place, without starting the component again.
  - The panel keeps keys that match `^[a-z][a-z0-9-]{0,31}$` with a value of at most 256 characters, takes the first value of a repeated key, drops a key without a value and keeps at most 8 keys.
  - `usePluginContext()` and the argument of a composer action's `onActivate` add `navigation.openRoom(roomId, { query?, replace? })`. It opens any room. The query replaces the room's whole query, and invalid input throws without navigating.
  - `@abinest/plugin-sdk-panel` exports the `PanelRoomQuery`, `PanelRoomOpenOptions` and `PanelPluginNavigation` types.
  - Whoever shares a link chooses the query values. Plugin routes must authorize what a value names.

- 352414c: Plugins can add their own kind of room to workspaces.

  - **Breaking:** `PanelRoomKind` in `@abinest/plugin-sdk-panel` gains `PLUGIN`. A plugin that handles every kind must handle it.
  - A plugin declares a room type with `app.rooms.registerType` and draws it with `ctx.rooms.registerRenderer`. Project admins create these rooms while the plugin is running.
  - Plugin rooms have no messages or calls. They are hidden while the plugin is disabled or uninstalled, and come back when it is installed and enabled again.
  - New `GET /api/v1/plugins/room-types`, and a new `PLUGIN_ROOM_TYPE_UNAVAILABLE` error code.
  - Room, directory and search room items carry `plugin`.
  - Plugin routes receive `req.room.plugin`. A `room` route without `roomKinds` also receives plugin rooms.
  - Upgrading runs one database migration. It adds a room kind and two columns, and changes no existing rows.

## 0.1.0

- Initial release.
