---
"@abinest/contracts": minor
"@abinest/api": minor
"@abinest/panel": minor
"@abinest/plugin-sdk-server": minor
"@abinest/plugin-sdk-panel": minor
---

Plugins can send live events to the people viewing their own plugin rooms.

- A plugin calls `app.realtime.publish({ roomId, event, data })`. Only the plugin's own `PLUGIN` rooms are accepted; any other room rejects. `event` is lowercase dot-separated segments such as `card.moved`, at most 64 characters. `data` is a JSON object of at most 4096 bytes. The host neither stores nor replays it, and everyone viewing the room receives it, so `data` must hold nothing a viewer may not see.
- Panel code listens with `usePluginContext().realtime.on(roomId, event, handler)` and gets only its own plugin's events for that room.
- `realtime.onReconnect(roomId, handler)` runs after every successful socket connect, once the open room's subscription is acknowledged. Refetch the room's state there, because events sent while the socket was down are lost.
- Both listeners return a function that stops them, and also stop when the Vue effect scope that added them is disposed.
- New `plugin.event` realtime event and `PluginEvent` type in `@abinest/contracts`.
- No database migration.
