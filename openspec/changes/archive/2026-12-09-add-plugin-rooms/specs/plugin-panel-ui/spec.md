# Spec Delta

## MODIFIED Requirements

### Requirement: Plugins register slot components during setup
`ctx.slots.register(slotId, component)`, `ctx.composer.registerAction`, `ctx.embeds.registerRenderer`, `ctx.rooms.registerRenderer` and `ctx.i18n.register` MUST be available only while `setup` runs. Registrations MUST be committed for that plugin only after `setup` settles successfully, all together. If `setup` throws or rejects, uses an unknown slot id, makes an invalid composer action, embed renderer, room renderer or catalog registration, or registers outside `setup`, none of that plugin's registrations MUST be kept.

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

#### Scenario: Invalid room renderer discards the slot
- **WHEN** a plugin's `setup` registers a valid header slot component and a room renderer with type `Board`
- **THEN** neither the header component nor the room renderer is kept

#### Scenario: Late catalog registration fails
- **WHEN** a plugin calls `ctx.i18n.register` after its `setup` has settled
- **THEN** the call throws and no catalog is merged

### Requirement: Room header actions slot
The room view header actions MUST render every component registered for `room.header.actions`, ordered by `pluginId`, before the host's own header actions. Each component MUST receive props `roomId` (string), `roomKind` (`ANNOUNCEMENT`, `CHAT`, `PRIVATE`, `GROUP` or `PLUGIN`) and `archived` (boolean) for the shown room. The slot MUST also render in a `PLUGIN` room, whether its body is the plugin component or the unavailable placeholder. A component MUST get new props when the user switches rooms.

#### Scenario: Hello button appears in a room header
- **WHEN** hello is loaded and the user opens a `CHAT` room
- **THEN** the header actions show hello's component before the mute button, with that room's `roomId`, `roomKind` `CHAT` and `archived` false

#### Scenario: Header actions in a plugin room
- **WHEN** hello is loaded and the user opens a `board` room of `board-plugin`
- **THEN** the header actions show hello's component with `roomKind` `PLUGIN`

#### Scenario: Room switch updates props
- **WHEN** the user switches from room A to room B
- **THEN** the plugin component's `roomId` prop is room B's id

#### Scenario: No plugin, no extra content
- **WHEN** no plugin registers for `room.header.actions`
- **THEN** the room header actions render exactly as they did before this change

### Requirement: Panel SDK package
`@abinest/plugin-sdk-panel` MUST export `definePanelPlugin`, the plugin context accessor for components, the plugin translation accessor, and types for the slot ids, slot props, composer actions and their `onActivate` argument, embed renderers and their props, room renderers and their props, locale catalogs, plugin context and `api` client. Its room kind type MUST include `PLUGIN`. It MUST declare `vue` and `naive-ui` as peer dependencies with the ranges the panel uses, and it MUST NOT bundle either. It MUST NOT depend on or bundle `vue-i18n`.

#### Scenario: Plugin author typechecks slot props
- **WHEN** a plugin registers a component for `room.header.actions` whose props do not accept `roomId: string`
- **THEN** typechecking the plugin fails

#### Scenario: Plugin author typechecks renderer props
- **WHEN** a plugin registers an embed renderer whose props do not accept `embedId: string`
- **THEN** typechecking the plugin fails

#### Scenario: Plugin author typechecks room renderer props
- **WHEN** a plugin registers a room renderer whose component props do not accept `roomId: string`
- **THEN** typechecking the plugin fails
