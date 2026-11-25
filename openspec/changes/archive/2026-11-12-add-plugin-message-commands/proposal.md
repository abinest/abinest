# Proposal

## Why

Server plugins can only register HTTP routes; they cannot look at a room message and write a reply. A bot message written with a slash command (`/hello`) and a persona brings the plugin inside the chat.

## What Changes

- `plugin.json` gets an optional `persona: { name }`. If present, a `UserRole.BOT` User is created at the boot/install upsert and linked with `PluginInstall.personaUserId`. Disable does not delete this User.
- The host holds `app.commands.register({ name, handle })`. A conflicting command name drops `start` (like `routes.register`).
- After a `CHAT` / `GROUP` create commits, if the author is not a BOT and the body is a registered `/command`, only that plugin's handle runs. `POST` immediately returns the user message; the plugin's reply becomes a separate `Message` + `message.created`. A handle/send error does not break the `201`.
- `app.messages.send({ roomId, body })` requires a persona; the host writes to `CHAT` / `GROUP` with membership-free, privileged writing. A BOT message does not trigger a command.
- Hello: persona + `/hello` + `send`. The existing `/ping` stays.
- **Database:** Prisma `UserRole` value `BOT`; `PluginInstall.personaUserId` an optional unique FK → `User`. A `User` reverse relation. Create-only migration; no backfill (a later reconcile links the persona). The delta spec lists each schema field.
- Contracts `userRoleSchema` stays `USER` | `ADMIN`; BOT does not appear as a role in the API.

Out of scope: a general `onCreated` listener, a composer `/` picker, `PRIVATE` / `ANNOUNCEMENT` commands, panel UI, ephemeral replies, swallowing the command text, sandbox, KV.

## Capabilities

### New Capabilities

- None.

### Modified Capabilities

- `plugins`: Manifest persona, BOT User, command registry, `messages.send`, hello proof. `PluginInstall` new column; the User plugin relation.
- `room-messages`: Command dispatch after a `CHAT` / `GROUP` post; plugin `send` is a real message; a BOT author does not trigger a command.
- `auth-session`: A `BOT` cannot get a session (login `AUTH_INVALID_CREDENTIALS`).
- `admin-users`: List/get/update do not present `BOT` rows as human accounts; the role `BOT` cannot be assigned.
- `runtime-seed`: The admin bootstrap counts "empty table" as the absence of `USER`/`ADMIN`; a BOT row alone does not skip the admin seed.

## Impact

- Prisma: `UserRole.BOT`, `plugin_installs.persona_user_id`. design.md shows the host/command/send flow with Mermaid.
- `@abinest/plugin-sdk-server`: command registry, AppCtx `commands` / `messages.send`.
- `apps/api`: reconcile persona, the MessagesService hook, privileged send, login/admin/seed BOT rules.
- `plugins/hello`: persona + `/hello`.
- No panel, no new HTTP endpoint, no Bruno (the existing `POST` message contract does not change).
