# plugin-composer-actions Specification

## Purpose

Lets a panel plugin add a declarative action to the message composer toolbar. The host draws the control and calls the plugin's handler when a member activates it; the plugin mounts whatever UI it needs, such as its own modal, and hands the resulting card back to be placed in the member's draft.

## Requirements

### Requirement: Panel plugins register composer actions
During `setup` a panel plugin MAY register composer actions. Each action MUST have an `id` matching `^[a-z][a-z0-9]*(-[a-z0-9]+)*$` of 1 to 64 characters, a `label` translation key, an `icon` component, a non-empty `roomKinds` list whose items are `CHAT` or `GROUP`, and an `onActivate` function. An `id` MUST be unique within the plugin. An invalid or duplicate action MUST discard all of that plugin's registrations.

#### Scenario: Valid action is committed
- **WHEN** plugin `poll` registers action `create-poll` for room kinds `CHAT` and `GROUP` with a label key, an icon and an `onActivate` function
- **THEN** after `setup` settles the action is available to composers

#### Scenario: Unsupported room kind fails setup
- **WHEN** a plugin registers an action whose `roomKinds` contains `PRIVATE`
- **THEN** none of that plugin's registrations are kept

#### Scenario: Duplicate id fails setup
- **WHEN** a plugin registers two actions with id `create-poll`
- **THEN** none of that plugin's registrations are kept

#### Scenario: Missing handler fails setup
- **WHEN** a plugin registers an action without an `onActivate` function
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
An action control MUST be disabled whenever the composer is disabled, including for an archived room. A disabled control MUST NOT call the action handler.

#### Scenario: Archived room disables the action
- **WHEN** a member views the composer of an archived `CHAT` room
- **THEN** the plugin action control is disabled and activating it does not call the handler

### Requirement: Activating an action calls the plugin handler
Activating an action control MUST call the action's `onActivate` once with one argument holding the plugin context (`pluginId`, `version`, `api`, the translate function and the active locale), the composer's `roomId` and `roomKind`, an `insert` function, and an `AbortSignal`. The host MUST NOT open a dialog or mount any plugin UI itself; the plugin mounts, focuses and unmounts whatever UI it needs. A disabled control MUST NOT call the handler. Calling the handler MUST NOT change the composer draft.

#### Scenario: Handler receives the room
- **WHEN** a member activates the poll control in `CHAT` room `r1`
- **THEN** `onActivate` is called once with `roomId` `r1`, `roomKind` `CHAT`, the plugin's context, `insert` and a signal that is not aborted

#### Scenario: Draft survives activation
- **WHEN** a member has typed a draft and activates the control
- **THEN** the composer still holds the same draft until `insert` is called

### Requirement: Handler inserts an embed into the draft
The `insert` function MUST take an embed id. When the id follows the inline token id grammar the host MUST insert one plugin token chip for it at the composer caret (or at the end of the draft when the editor has no caret), keep the rest of the draft, move focus back to the composer, and return `true`. The host MUST NOT send the message. The plugin token is validated when the member sends, under the message write rules. A value that does not follow the grammar MUST be ignored and logged, MUST NOT change the draft, and `insert` MUST return `false`. After the signal is aborted, `insert` MUST do nothing and return `false`.

#### Scenario: Created poll lands in the draft
- **WHEN** a member has typed `Where should we eat?` and the plugin calls `insert("cm3x")`
- **THEN** the draft holds `Where should we eat?` followed by a `[poll]` chip, `insert` returns `true` and no message is sent

#### Scenario: Member sends the draft
- **WHEN** the member then sends that draft in the room that embed `cm3x` belongs to
- **THEN** the stored body is `Where should we eat? <plugin:cm3x>`

#### Scenario: Invalid id is ignored
- **WHEN** the plugin calls `insert("bad id")`
- **THEN** the draft is unchanged, the error is logged and `insert` returns `false`

### Requirement: Handler lifetime ends with the composer's room
The host MUST abort the signal it gave to a handler call when the member switches to another room or the composer unmounts. A handler that mounted UI is responsible for closing it when the signal aborts.

#### Scenario: Room switch aborts the signal
- **WHEN** a member activates the poll control in room A and then switches to room B
- **THEN** the signal from that call is aborted and a later `insert` from that call does nothing

### Requirement: Handler failure is isolated
If `onActivate` throws or returns a promise that rejects, the host MUST log the error to the console and keep the composer and the page usable.

#### Scenario: Throwing handler
- **WHEN** a plugin's `onActivate` throws
- **THEN** the error is logged and the member can keep typing in the composer

#### Scenario: Rejecting handler
- **WHEN** a plugin's `onActivate` returns a promise that rejects
- **THEN** the error is logged and the composer stays usable
