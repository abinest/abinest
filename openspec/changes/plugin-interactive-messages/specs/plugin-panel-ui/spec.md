# Spec Delta

## MODIFIED Requirements

### Requirement: Plugins register slot components during setup
`ctx.slots.register(slotId, component)`, `ctx.composer.registerAction`, `ctx.embeds.registerRenderer` and `ctx.i18n.register` MUST be available only while `setup` runs. Registrations MUST be committed for that plugin only after `setup` settles successfully, all together. If `setup` throws or rejects, uses an unknown slot id, makes an invalid composer action, embed renderer or catalog registration, or registers outside `setup`, none of that plugin's registrations MUST be kept.

#### Scenario: Registration is committed after setup
- **WHEN** hello's `setup` registers a component for `room.header.actions` and returns
- **THEN** that component is available to the room header actions slot

#### Scenario: Unknown slot discards all registrations
- **WHEN** a plugin's `setup` registers one valid slot and one unknown slot id
- **THEN** no component of that plugin is rendered in any slot

#### Scenario: Late registration fails
- **WHEN** a plugin calls `ctx.slots.register` after its `setup` has settled
- **THEN** the call throws and nothing is registered

#### Scenario: Invalid action discards the slot
- **WHEN** a plugin's `setup` registers a valid header slot component and an invalid composer action
- **THEN** neither the header component nor the action is kept

#### Scenario: Late catalog registration fails
- **WHEN** a plugin calls `ctx.i18n.register` after its `setup` has settled
- **THEN** the call throws and no catalog is merged

### Requirement: Slot components can read their plugin context
A component the host mounts for a plugin (a slot component, a composer action dialog component or an embed renderer) and its descendants MUST be able to read the context of the plugin that registered it (`pluginId`, `version`, `api`, and the translate function and active locale) through the panel SDK. Two plugins' components MUST each see their own context.

#### Scenario: Component reads its own plugin id
- **WHEN** hello's header component reads the plugin context
- **THEN** `pluginId` is `hello`

#### Scenario: Renderer reads its own plugin id
- **WHEN** plugin `poll-plugin`'s embed renderer reads the plugin context
- **THEN** `pluginId` is `poll-plugin` and `api` targets `/api/v1/ext/poll-plugin`

### Requirement: Plugin api client is scoped to the plugin backend
`ctx.api` MUST offer `get`, `post`, `put`, `patch` and `delete` for paths relative to `/api/v1/ext/<pluginId>`. Requests MUST carry the session cookies and the panel's CSRF header. `get` MUST accept query params. A call MUST resolve with the parsed JSON body on `2xx` and reject with an error carrying the HTTP status, the problem `code` and, when present, the problem `pluginCode` otherwise. A path that does not start with `/` or that contains `..` MUST reject without sending a request.

#### Scenario: Get with query
- **WHEN** hello calls `api.get("/calls", { roomId: "r1" })`
- **THEN** the panel sends `GET /api/v1/ext/hello/calls?roomId=r1` with the session cookies and resolves with the response body

#### Scenario: Error status rejects
- **WHEN** a plugin route responds `504` with code `PLUGIN_TIMEOUT`
- **THEN** the call rejects with status `504` and code `PLUGIN_TIMEOUT`

#### Scenario: Plugin code reaches the caller
- **WHEN** a plugin route responds `409` with code `PLUGIN_REJECTED` and `pluginCode` `POLL_CLOSED`
- **THEN** the call rejects with status `409`, code `PLUGIN_REJECTED` and `pluginCode` `POLL_CLOSED`

#### Scenario: Escaping path rejected
- **WHEN** a plugin calls `api.get("/../users")`
- **THEN** the call rejects and no request is sent

### Requirement: Panel SDK package
`@abinest/plugin-sdk-panel` MUST export `definePanelPlugin`, the plugin context accessor for components, the plugin translation accessor, the user chip component, and types for the slot ids, slot props, composer actions and their dialog props and `insert` emit, embed renderers and their props, locale catalogs, plugin context and `api` client. It MUST declare `vue` and `naive-ui` as peer dependencies with the ranges the panel uses, and it MUST NOT bundle either. It MUST NOT depend on or bundle `vue-i18n`.

#### Scenario: Plugin author typechecks slot props
- **WHEN** a plugin registers a component for `room.header.actions` whose props do not accept `roomId: string`
- **THEN** typechecking the plugin fails

#### Scenario: Plugin author typechecks renderer props
- **WHEN** a plugin registers an embed renderer whose props do not accept `embedId: string`
- **THEN** typechecking the plugin fails

## ADDED Requirements

### Requirement: Plugin components show room people through a host user chip
The panel SDK user chip MUST take `roomId` and `userId` and render the host's person presentation for that user: avatar or initials and display name, opening the shared person preview and dialog like a message author. The host MUST resolve identities through the room people lookup, batching ids requested together. The plugin MUST NOT receive the resolved identity.

#### Scenario: Chip shows a member
- **WHEN** a plugin component renders the user chip for room `r1` and user `u1` whose name is Ada
- **THEN** the chip shows Ada's face and the name Ada, and activating it opens the person dialog

#### Scenario: Chips batch their lookup
- **WHEN** a plugin component renders chips for ten users of the same room at once
- **THEN** the panel resolves them with one people request for that room

### Requirement: User chip handles people it cannot resolve
When the people lookup omits the user, or the lookup fails, the chip MUST show a neutral translated "Unknown user" label with initials fallback and no person preview or dialog.

#### Scenario: Former member
- **WHEN** a plugin component renders the user chip for a user who can no longer see the room
- **THEN** the chip shows "Unknown user" and does not open a person dialog
