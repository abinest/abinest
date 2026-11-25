# Spec Delta

## ADDED Requirements

### Requirement: USER mention views include public identity
Each USER mention object on a message create, list, get, patch, or realtime payload MUST include `userId`, `label`, `email`, `name`, and `avatarUpdatedAt`. `label` MUST remain the display text used on the tag (name when non-blank, otherwise email). `avatarUpdatedAt` MUST be an ISO datetime string when that user has an avatar, or null when they do not. The object MUST NOT include avatar URLs or storage keys. EVERYONE mentions MUST NOT appear in that USER mention list. This change MUST NOT alter the `MessageMention` table, mention tokens in `body`, or mention candidate search.

#### Scenario: Mention includes the avatar stamp
- **WHEN** a caller lists a message that mentions a participant who has an avatar
- **THEN** that USER mention includes that user's id, label, email, name, and a non-null `avatarUpdatedAt`

#### Scenario: Mention without an avatar
- **WHEN** a caller lists a message that mentions a participant whose `avatarUpdatedAt` is null
- **THEN** that USER mention includes `avatarUpdatedAt` null and still includes email and name

### Requirement: Rendered USER mention tags are person-profile hotspots
A confirmed or outgoing message body that renders a USER mention tag MUST treat that tag as a person-profile hotspot for the mentioned user, using the mention view's public identity fields. The tag MUST still omit the presence indicator. The `@everyone` tag MUST NOT be a person-profile hotspot. Activating a candidate in the mention suggestion list MUST still insert that mention and MUST NOT open the person preview or dialog.

#### Scenario: Body tag opens the person dialog
- **WHEN** a signed-in user activates a USER mention tag in a confirmed message body
- **THEN** the person-profile dialog opens for that mentioned user and the route is unchanged

#### Scenario: Everyone tag stays inert
- **WHEN** a signed-in user activates an `@everyone` tag in a message body
- **THEN** the person preview and dialog stay closed

#### Scenario: Suggestion still inserts
- **WHEN** a signed-in user activates a user row in the mention suggestion list
- **THEN** that mention is inserted into the composer and the person dialog does not open
