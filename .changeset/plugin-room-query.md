---
"@abinest/panel": minor
"@abinest/plugin-sdk-panel": minor
---

Plugin rooms can be linked to with a URL query, such as `/rooms/<roomId>?issue=42`.

- A room renderer receives a new `query` prop: the room's URL query as a read-only record of strings. It changes in place, without starting the component again.
- The panel keeps keys that match `^[a-z][a-z0-9-]{0,31}$` with a value of at most 256 characters, takes the first value of a repeated key, drops a key without a value and keeps at most 8 keys.
- `usePluginContext()` and the argument of a composer action's `onActivate` add `navigation.openRoom(roomId, { query?, replace? })`. It opens any room. The query replaces the room's whole query, and invalid input throws without navigating.
- `@abinest/plugin-sdk-panel` exports the `PanelRoomQuery`, `PanelRoomOpenOptions` and `PanelPluginNavigation` types.
- Whoever shares a link chooses the query values. Plugin routes must authorize what a value names.
