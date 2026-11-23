---
"@abinest/plugin-sdk-server": minor
---

Plugins can put interactive cards inside members' messages. A plugin that uses the new APIs declares `engines.sdk` `^0.2.0`.

- `app.embeds.create({ roomId, kind, ref })` registers a card for a room and returns the host embed id; `app.embeds.publish(kind, ref, data)` pushes live data (a JSON object up to 4096 bytes) to everyone viewing the room.
- Routes can set `scope: "room" | "embed"` and `roomKinds`. The host checks room access itself and passes `req.room` and `req.embed` to the handler.
- `PluginHttpError(status, code, message?)` and `isPluginHttpError` let a route reject with `400`, `403`, `404`, `409` or `422` and a plugin error code. The host answers with `PLUGIN_REJECTED` and `pluginCode`.
- `escapeMessageText(text)` escapes plain text so it cannot become a mention, command or card in a message body.
- New types: `PluginRouteScope`, `PluginReqRoom`, `PluginReqEmbed`, `PluginHttpErrorStatus`.
