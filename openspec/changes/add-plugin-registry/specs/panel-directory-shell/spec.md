# Spec Delta

## ADDED Requirements

### Requirement: Chat stream delegates plugin messages to a slot
Opening `/rooms/:roomId` for a `CHAT` room MUST keep the existing stream chrome (author, time, avatar grouping, composer when not archived). When a message's `pluginId` is non-null, that row MUST render the `message-type` contribution for that id instead of the markdown body and MUST NOT show attachments on that row. When `pluginId` is null, the row MUST keep the markdown body and attachments behavior. The stream MUST NOT import a plugin package by name.

#### Scenario: Poll row uses the card
- **WHEN** a project member views a chat that contains a poll message and a markdown message
- **THEN** the poll row shows the poll card and the markdown row shows its body

### Requirement: Project detail lists installed plugin switches
When a membership admin opens project detail, the screen MUST list every installed plugin with a switch bound to that project's enabled state. Toggling MUST call `PATCH /projects/:slug/plugins/:pluginId` with `{ enabled }`. The switch MUST stay busy until the write settles. Failure MUST show the translated error code in the page flow. Success MUST use the existing write-success toast. A membership `MEMBER` MUST NOT see the plugin switches. The project name and description form MUST remain.

#### Scenario: Admin disables poll on the project
- **WHEN** a membership admin turns the poll switch off
- **THEN** the panel sends `{ "enabled": false }` and a later visit shows the switch off

#### Scenario: Member does not see switches
- **WHEN** a membership `MEMBER` opens project detail while poll is installed
- **THEN** the plugin switches are absent and the name form follows membership rules
