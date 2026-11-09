# Spec Delta

## Purpose

Kurulu ve projede açık Anket eklentisinin sohbet odasında anket oluşturmasını, tek oy kabul etmesini ve oyları `plugin_poll` şemasında tutmasını tanımlar.

## ADDED Requirements

### Requirement: Poll tables live in schema plugin_poll
Installing `poll` MUST create PostgreSQL schema `plugin_poll` in the same database as `public` and MUST create table `plugin_poll.polls` with: required `id` text primary key; required `message_id` text not null unique referencing `public.messages(id)` on delete cascade; required `room_id` text not null referencing `public.rooms(id)` on delete cascade; required `question` text not null; required `created_at` timestamptz not null default now(); required `updated_at` timestamptz not null. Installing MUST create table `plugin_poll.poll_options` with: required `id` text primary key; required `poll_id` text not null referencing `plugin_poll.polls(id)` on delete cascade; required `label` text not null; required `position` integer not null; required unique `(poll_id, position)`. Installing MUST create table `plugin_poll.poll_votes` with: required `id` text primary key; required `poll_id` text not null referencing `plugin_poll.polls(id)` on delete cascade; required `option_id` text not null referencing `plugin_poll.poll_options(id)` on delete cascade; required `user_id` text not null referencing `public.users(id)` on delete cascade; required `created_at` timestamptz not null default now(); required unique `(poll_id, user_id)`. Those tables MUST NOT appear as models in the host Prisma schema. Uninstalling `poll` MUST NOT drop schema `plugin_poll` or those tables. This change MUST NOT backfill polls. Schema and table creation MUST run only through the plugin SQL files applied by install, not through the host create-only Prisma migration.

#### Scenario: Install creates poll schema
- **WHEN** an admin installs `poll`
- **THEN** schema `plugin_poll` exists with `polls`, `poll_options`, and `poll_votes`

#### Scenario: Message delete cascades the poll
- **WHEN** a chat message that owns a poll is deleted
- **THEN** that poll, its options, and its votes are removed

#### Scenario: Host schema omits poll models
- **WHEN** the host Prisma schema is read
- **THEN** it has no `Poll`, `PollOption`, or `PollVote` model

### Requirement: Member creates a poll in an active chat room
A caller who has a membership on the project MUST be able to create a poll through `POST /rooms/:roomId/polls` when `poll` is active for that project, the room kind is `CHAT`, and `archivedAt` is null. The body MUST be `{ question, options }` where `question` is a trimmed string of 1 to 200 characters and `options` is an array of 2 to 10 unique trimmed strings of 1 to 120 characters each. A successful create MUST persist one `Message` in that room whose `body` is the question, `title` is empty, `parentId` is empty, `pluginId` is `poll`, `pluginRef` is the new poll id, and `attachments` is empty, MUST persist one `plugin_poll.polls` row pointing at that message, MUST persist one `poll_options` row per option with `position` `0..n-1` in request order, MUST emit the same `message.created` fan-out as a chat post, and MUST return the poll including id, message id, question, options with zero counts, and the caller's vote null. The message and poll rows MUST both exist or neither MUST exist. A `PRIVATE`, `GROUP`, or `ANNOUNCEMENT` room MUST be rejected with `409` and `ROOM_KIND_INVALID`. An archived `CHAT` room MUST be rejected with `409` and `ROOM_ARCHIVED`. When `poll` is not installed or is disabled for that project, the system MUST respond with `409` and `PLUGIN_INACTIVE` and MUST NOT persist a message. Duplicate option labels after trim, too few options, too many options, or an over-length question MUST be rejected with `422` and `VALIDATION_FAILED`. A caller with no membership MUST receive `404` and `ROOM_NOT_FOUND`. A request without a valid session MUST be rejected with `401`.

#### Scenario: Member creates a two-option poll
- **WHEN** a project member posts `{ "question": "Sprint 12?", "options": ["Yes", "No"] }` in an active chat whose project has poll on
- **THEN** the room has a message with that body, `pluginId` `poll`, and two options with count 0

#### Scenario: Inactive project cannot poll
- **WHEN** a member posts a valid poll body in a chat whose project has poll disabled
- **THEN** the system responds with `409` and `PLUGIN_INACTIVE` and no message is created

#### Scenario: Private room rejects poll
- **WHEN** a participant posts a poll body in a `PRIVATE` room
- **THEN** the system responds with `409` and `ROOM_KIND_INVALID`

### Requirement: Member votes once per poll
A caller who can see the poll's room MUST be able to vote through `POST /polls/:pollId/votes` with body `{ optionId }`. `poll` MUST be active for that room's project. A successful vote MUST upsert the caller's single `poll_votes` row for that poll to that option, MUST NOT let the caller keep two options, MUST return the poll with updated counts and the caller's `optionId`, and MUST emit `poll.updated` to that room. Voting for an option that does not belong to the poll MUST produce `404` and `POLL_OPTION_NOT_FOUND`. A missing poll, or a poll whose room the caller cannot see, MUST produce `404` and `POLL_NOT_FOUND`. When `poll` is not installed or is disabled for that project, the system MUST respond with `409` and `PLUGIN_INACTIVE` and MUST NOT change votes. A body that omits `optionId` MUST be rejected with `422` and `VALIDATION_FAILED`. `POLL_NOT_FOUND` and `POLL_OPTION_NOT_FOUND` MUST be stable error codes with HTTP status `404`.

#### Scenario: First vote
- **WHEN** a member votes for option A on a poll they can see
- **THEN** that option's count is 1 and the response names option A as their vote

#### Scenario: Change vote
- **WHEN** that member later votes for option B
- **THEN** option A count is 0, option B count is 1, and they have one vote row

#### Scenario: Disabled project freezes votes
- **WHEN** poll is disabled on the project and a member votes
- **THEN** the system responds with `409` and `PLUGIN_INACTIVE` and counts are unchanged

### Requirement: Member reads a poll they can see
A caller who can see the poll's room MUST be able to read `GET /polls/:pollId`. The body MUST include id, message id, room id, question, options with id, label, position, and non-negative vote count, and `votedOptionId` as the caller's option id or null. A missing poll or a poll in a room the caller cannot see MUST produce `404` and `POLL_NOT_FOUND`. Uninstall MUST NOT delete the row; a read while uninstalled MUST still succeed for a caller who can see the room so the stream can show an inactive card. A request without a valid session MUST be rejected with `401`.

#### Scenario: Author reads own poll
- **WHEN** the creating member gets the poll id
- **THEN** the body includes the question, two options at count 0, and `votedOptionId` null

#### Scenario: Foreign room is hidden
- **WHEN** a signed-in user who cannot see the room gets that poll id
- **THEN** the system responds with `404` and `POLL_NOT_FOUND`

### Requirement: Chat composer offers Anket when poll is active
When the compact composer is shown for a non-archived `CHAT` room whose project has `poll` active, the format icon row MUST include an Anket control labeled in the active locale. Activating it MUST open a dialog that collects a question and two to ten options and MUST submit `POST /rooms/:roomId/polls` instead of the markdown send. The control MUST be absent in `PRIVATE`, `GROUP`, and `ANNOUNCEMENT` composers, in archived chats, and when `poll` is inactive. The host composer MUST NOT import the poll package by name. Pending files MUST NOT be required for a poll submit.

#### Scenario: Active chat shows Anket
- **WHEN** a member opens a non-archived chat whose project has poll on
- **THEN** the format icon row includes Anket beside attach

#### Scenario: Disabled chat hides Anket
- **WHEN** poll is disabled for that project
- **THEN** the Anket control is absent and attach remains

### Requirement: Stream renders a poll card for plugin poll messages
When a `CHAT` stream message has `pluginId` `poll` and a `pluginRef`, the panel MUST render the poll message-type card instead of the markdown body for that row. The card MUST show the question, each option label, each vote count, and a control to vote when poll is active for that project. The author, time, avatar, and grouping rules MUST stay the host stream's. When poll is inactive or uninstalled, the card MUST stay visible and MUST NOT offer a vote control. The stream MUST NOT import the poll package by name. A poll message MUST NOT show attachments.

#### Scenario: Poll message shows a card
- **WHEN** a member views a chat message whose `pluginId` is `poll`
- **THEN** the row shows the poll card and does not render the question as markdown

#### Scenario: Inactive poll is read-only
- **WHEN** poll is later disabled on that project
- **THEN** existing poll cards remain and their vote controls are absent
