# @abinest/plugin-sdk-server

## 0.2.0

### Minor Changes

- c892d9c: Plugins can read users, projects, rooms and the people in them through the host.

  - New lookups on the plugin context: `app.users.get` and `app.users.search`, `app.projects.get` and `app.projects.members`, `app.rooms.get` and `app.rooms.participants`. They only read.
  - The lookups read as the plugin, not as the signed-in user: a plugin sees every user, including email addresses, and every project and its members. Check an id taken from a request before returning the result to a caller.
  - Private rooms and the rooms of disabled or uninstalled plugins are out of reach.
  - `members` and `participants` return cursor pages, 50 items by default and 100 at most.
  - Plugin routes receive `req.room.projectId`, which is `null` for a room that belongs to no project.
  - New `PluginUser`, `PluginMember`, `PluginProject`, `PluginRoom`, `PluginUserPage` and `PluginMemberPage` types.
  - No database migration.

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

- 352414c: Plugins can add their own kind of room to workspaces.

  - **Breaking:** `PanelRoomKind` in `@abinest/plugin-sdk-panel` gains `PLUGIN`. A plugin that handles every kind must handle it.
  - A plugin declares a room type with `app.rooms.registerType` and draws it with `ctx.rooms.registerRenderer`. Project admins create these rooms while the plugin is running.
  - Plugin rooms have no messages or calls. They are hidden while the plugin is disabled or uninstalled, and come back when it is installed and enabled again.
  - New `GET /api/v1/plugins/room-types`, and a new `PLUGIN_ROOM_TYPE_UNAVAILABLE` error code.
  - Room, directory and search room items carry `plugin`.
  - Plugin routes receive `req.room.plugin`. A `room` route without `roomKinds` also receives plugin rooms.
  - Upgrading runs one database migration. It adds a room kind and two columns, and changes no existing rows.

### Patch Changes

- Updated dependencies [59965a7]
- Updated dependencies [da02162]
- Updated dependencies [8858baa]
- Updated dependencies [e92eab0]
- Updated dependencies [0cb50b8]
- Updated dependencies [a4898a1]
- Updated dependencies [d6925bc]
- Updated dependencies [66938e1]
- Updated dependencies [761ecc8]
- Updated dependencies [a7d659a]
- Updated dependencies [dd8a040]
- Updated dependencies [a4661b8]
- Updated dependencies [c892d9c]
- Updated dependencies [2efd3fc]
- Updated dependencies [65677af]
- Updated dependencies [610425f]
- Updated dependencies [352414c]
- Updated dependencies [fcdb906]
- Updated dependencies [c69f555]
- Updated dependencies [88ce914]
- Updated dependencies [da02162]
- Updated dependencies [7ea45ab]
  - @abinest/contracts@0.2.0

## 0.1.0

- Initial release.
