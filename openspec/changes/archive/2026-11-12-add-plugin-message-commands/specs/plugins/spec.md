# Spec Delta

## MODIFIED Requirements

### Requirement: PluginInstall row shape
The Prisma `PluginInstall` model MUST map to `plugin_installs` with required `id` string PK defaulting to cuid, required unique `pluginId` string of 1 to 64 characters stored as `VarChar(64)`, required `enabled` boolean defaulting to true, optional unique `personaUserId` string FK to `User.id` with `onDelete: Restrict`, required `createdAt` datetime defaulting to now, and required `updatedAt` datetime. `User` MUST have an optional one-to-one reverse relation for that FK. The table MUST NOT add version, checksum, runtime status, last-error, contributions, permissions, or `installedBy`. No backfill MUST run.

#### Scenario: Fresh schema
- **WHEN** the schema is applied to a database that had no plugin tables
- **THEN** `plugin_installs` has exactly those columns and uniqueness and contains no rows

#### Scenario: No catalog columns
- **WHEN** a `PluginInstall` row exists
- **THEN** it has no version, checksum, runtime status, last-error, contributions, permissions, or `installedBy` columns

#### Scenario: Persona foreign key
- **WHEN** a `PluginInstall` row has a `personaUserId`
- **THEN** that value is a unique FK to `users.id` and deleting that user is restricted while the install row points at it

### Requirement: plugin.json manifest
A plugin root MUST contain `plugin.json` as a strict object with required `id` (1 to 64 characters matching `^[a-z][a-z0-9]*(-[a-z0-9]+)*$`), required `version` matching `major.minor.patch` with no prerelease, and optional `persona` as a strict object with required `name` (trimmed 1 to 120 characters). Unknown fields MUST fail parse. The file MUST NOT require `entry`, permissions, or contributions.

#### Scenario: Valid hello manifest
- **WHEN** `plugin.json` is `{ "id": "hello", "version": "0.0.1" }`
- **THEN** the host accepts it

#### Scenario: Valid persona
- **WHEN** `plugin.json` is `{ "id": "hello", "version": "0.0.1", "persona": { "name": "Hello" } }`
- **THEN** the host accepts it

#### Scenario: Extra field rejected
- **WHEN** `plugin.json` includes a field other than `id`, `version`, and `persona`
- **THEN** the host rejects the manifest and does not start that plugin

#### Scenario: Invalid id rejected
- **WHEN** `id` is `Hello` or `hello_plugin`
- **THEN** the host rejects the manifest and does not start that plugin

#### Scenario: Invalid persona rejected
- **WHEN** `persona` is `true` or `{ "name": "Hello", "avatar": "x" }` or `{ "name": "" }`
- **THEN** the host rejects the manifest and does not start that plugin

## ADDED Requirements

### Requirement: UserRole includes BOT
The Prisma `UserRole` enum MUST include `USER`, `ADMIN`, and `BOT`. `User.role` MUST keep default `USER`. Existing rows MUST NOT be updated to `BOT`. Shared HTTP contracts MUST keep caller and admin-updatable roles as `USER` and `ADMIN` only.

#### Scenario: Enum values
- **WHEN** the schema is applied
- **THEN** `UserRole` accepts `USER`, `ADMIN`, and `BOT` and existing users remain `USER` or `ADMIN`

### Requirement: Persona schema migration is create-only with no data SQL
The database change for `UserRole.BOT` and `PluginInstall.personaUserId` MUST be produced only by the API Prisma create-only migration script. The generated SQL MUST NOT be hand-edited. The migration MUST NOT insert, update, or delete rows.

#### Scenario: Empty persona column after migrate
- **WHEN** the migration is applied on a database that already has `plugin_installs` rows
- **THEN** those rows have null `personaUserId` and no user row is inserted by the migration

### Requirement: Install initializes a persona user when the manifest asks
When a valid manifest with `persona` is upserted and that install's `personaUserId` is null, the host MUST create one `User` with role `BOT` in the same Prisma transaction as setting `personaUserId`. The user MUST use manifest `name`, lowercase email `{pluginId}@bot.example.com`, `emailVerified` true, and an unusable password hash that MUST NOT be logged.

#### Scenario: First hello persona
- **WHEN** boot upserts hello with `persona.name` `Hello` and the install has null `personaUserId`
- **THEN** one `BOT` user exists with email `hello@bot.example.com` and name `Hello`, and the install's `personaUserId` is that user

#### Scenario: Manifest without persona
- **WHEN** a valid plugin has no `persona` field
- **THEN** no user is created for that plugin and `personaUserId` stays null

### Requirement: Persona user is reused and kept
A later upsert of a plugin that already has `personaUserId` MUST reuse that user and MUST update only `name` from the current manifest. Disable MUST NOT delete the user. A failed persona create MUST skip `start` for that plugin and MUST leave the API up.

#### Scenario: Reconcile reuses persona
- **WHEN** hello already has a persona user and boot upserts hello again with `persona.name` `Hello Bot`
- **THEN** no second user is created, `personaUserId` is unchanged, and that user's name is `Hello Bot`

#### Scenario: Disable keeps persona
- **WHEN** an admin disables hello whose persona user has authored messages
- **THEN** that user row still exists and those messages keep that `authorId`

#### Scenario: Failed persona create skips start
- **WHEN** hello has `persona` and creating the BOT user throws
- **THEN** hello is not running and the API stays up

### Requirement: Plugin registers slash commands at start
A running plugin MUST register slash commands only during `start` through AppCtx. Each command MUST have a `name` matching `^[a-z][a-z0-9]*(-[a-z0-9]+)*$` of 1 to 64 characters and a `handle` function. Duplicate `name` across running plugins MUST fail that `start`, MUST leave that plugin not running, and MUST NOT keep that plugin's routes or commands. `stop` MUST drop that plugin's commands.

#### Scenario: Hello registers hello
- **WHEN** hello `start` registers command name `hello`
- **THEN** later `/hello` in a chat room is owned by hello

#### Scenario: Duplicate command fails start
- **WHEN** a second enabled plugin registers command name `hello` while hello is running
- **THEN** that second plugin is not running and hello still owns `hello`

#### Scenario: Stop clears commands
- **WHEN** hello is disabled after registering `hello`
- **THEN** `/hello` is not dispatched to hello

### Requirement: Plugin can send a chat body as its persona
A running plugin whose install has a persona user MUST send through AppCtx a `roomId` and a trimmed `body` of 1 to 4000 characters with no `title` or `fileIds`. The host MUST persist that message as the persona author in a non-archived `CHAT` or `GROUP` room without membership, using the same post-commit realtime path as a member post.

#### Scenario: Hello sends in chat
- **WHEN** running hello with a persona sends body `selam` to a non-archived `CHAT` room
- **THEN** one message exists in that room whose author is the hello persona and subscribers receive `message.created`

### Requirement: Plugin send rejects disallowed rooms and missing persona
A plugin send MUST NOT persist when `personaUserId` is null, when the room is archived, or when the room kind is not `CHAT` or `GROUP`.

#### Scenario: Send without persona fails
- **WHEN** a running plugin with null `personaUserId` sends a body
- **THEN** no message is persisted

#### Scenario: Private room is rejected
- **WHEN** a plugin sends a body to a `PRIVATE` room
- **THEN** no message is persisted

### Requirement: Hello proves command and send
The hello plugin MUST declare `persona.name` `Hello`, MUST keep session `GET /ping`, MUST register command `hello`, and MUST send a non-empty body to the command's room from that handle.

#### Scenario: Hello command replies
- **WHEN** a project member posts `/hello` in a `CHAT` room while hello is running with a persona
- **THEN** the create response is that member's message and a later message in that room is authored by the hello persona
