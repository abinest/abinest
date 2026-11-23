# Spec Delta

## Purpose

Lets a panel plugin add a declarative action to the message composer toolbar that opens a host-owned dialog with the plugin's own form component, so plugins can collect structured input without slash commands and place the resulting card into the member's draft.

## ADDED Requirements

### Requirement: Panel plugins register composer actions
During `setup` a panel plugin MAY register composer actions. Each action MUST have an `id` matching `^[a-z][a-z0-9]*(-[a-z0-9]+)*$` of 1 to 64 characters, a `label` translation key, an `icon` component, a non-empty `roomKinds` list whose items are `CHAT` or `GROUP`, and a `dialog` with a `title` translation key and a `component`. An `id` MUST be unique within the plugin. An invalid or duplicate action MUST discard all of that plugin's registrations.

#### Scenario: Valid action is committed
- **WHEN** plugin `poll` registers action `create-poll` for room kinds `CHAT` and `GROUP` with a label key, an icon and a dialog
- **THEN** after `setup` settles the action is available to composers

#### Scenario: Unsupported room kind fails setup
- **WHEN** a plugin registers an action whose `roomKinds` contains `PRIVATE`
- **THEN** none of that plugin's registrations are kept

#### Scenario: Duplicate id fails setup
- **WHEN** a plugin registers two actions with id `create-poll`
- **THEN** none of that plugin's registrations are kept

### Requirement: Compact composer shows actions for its room kind
The compact composer of a room MUST show, in the format icon row after the attach control, one control for every committed action whose `roomKinds` contains the room kind. Controls MUST be ordered by `pluginId`, then by registration order. Each control MUST show the action icon and use the translated `label` as its accessible name and tooltip. The thread reply composer, the thread post form and edit mode MUST NOT show action controls. Actions MUST NOT add a second row to the composer.

#### Scenario: Chat composer shows the action
- **WHEN** plugin `poll` has action `create-poll` for `CHAT` and a member opens a `CHAT` room
- **THEN** the composer shows the poll control after the attach control on the same row

#### Scenario: Private room shows nothing
- **WHEN** a member opens a `PRIVATE` room
- **THEN** the composer shows no plugin action controls

#### Scenario: Edit mode hides actions
- **WHEN** a member enters edit mode for their own message in a `CHAT` room
- **THEN** no plugin action control is shown until edit mode ends

#### Scenario: No actions, no change
- **WHEN** no plugin registers a composer action
- **THEN** the composer renders exactly as it did before this change

### Requirement: Action controls follow the composer disabled state
An action control MUST be disabled whenever the composer is disabled, including for an archived room. A disabled control MUST NOT open its dialog.

#### Scenario: Archived room disables the action
- **WHEN** a member views the composer of an archived `CHAT` room
- **THEN** the plugin action control is disabled and activating it opens nothing

### Requirement: Activating an action opens a host dialog
Activating an action control MUST open one host-owned modal dialog titled with the translated `dialog.title` and mount the plugin `dialog.component` inside it with the plugin context. The component MUST receive props `roomId` and `roomKind` for the composer's room. The dialog MUST close when the member uses its close control, presses Escape, or the component emits `close`. Clicking outside the dialog MUST NOT close it. Closing MUST unmount the component. Closing without an `insert` MUST NOT change the composer draft.

#### Scenario: Dialog mounts the plugin form
- **WHEN** a member activates the poll control in `CHAT` room `r1`
- **THEN** a dialog opens with the translated title and the plugin component receives `roomId` `r1` and `roomKind` `CHAT`

#### Scenario: Component closes the dialog
- **WHEN** the plugin component emits `close`
- **THEN** the dialog closes and the component is unmounted

#### Scenario: Draft survives the dialog
- **WHEN** a member has typed a draft, opens the dialog and closes it
- **THEN** the composer still holds the same draft

### Requirement: Dialog inserts an embed into the draft
The dialog component MAY emit `insert` with an embed id. The host MUST then close the dialog, insert one plugin token chip for that id at the composer caret (or at the end of the draft when the editor has no caret), keep the rest of the draft, and move focus back to the composer. The host MUST NOT send the message. The plugin token is validated when the member sends, under the message write rules. An `insert` with a value that does not follow the inline token id grammar MUST be ignored and logged, and MUST close the dialog without changing the draft.

#### Scenario: Created poll lands in the draft
- **WHEN** a member has typed `Where should we eat?`, opens the poll dialog and the component emits `insert` with `cm3x`
- **THEN** the dialog closes, the draft holds `Where should we eat?` followed by a `[poll]` chip, and no message is sent

#### Scenario: Member sends the draft
- **WHEN** the member then sends that draft in the room that embed `cm3x` belongs to
- **THEN** the stored body is `Where should we eat? <plugin:cm3x>`

#### Scenario: Invalid id is ignored
- **WHEN** the component emits `insert` with `bad id`
- **THEN** the dialog closes, the draft is unchanged and the error is logged

### Requirement: Dialog closes when the room changes
When the member switches to another room while an action dialog is open, the dialog MUST close and unmount the component before the new room renders its composer.

#### Scenario: Room switch closes the dialog
- **WHEN** a member opens the poll dialog in room A and then switches to room B
- **THEN** the dialog is closed and no plugin component holds room A's id

### Requirement: Dialog component failure is isolated
If the dialog component throws during setup, render or a lifecycle hook, the host MUST log the error to the console, close the dialog, and keep the composer and the page usable.

#### Scenario: Throwing form
- **WHEN** a plugin dialog component throws while rendering
- **THEN** the dialog closes, the error is logged and the member can keep typing in the composer
