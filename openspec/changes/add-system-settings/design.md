# Design

## Context

See proposal.md (Why). Constraints from the current code:

- `env.schema.ts` is parsed once at boot by `@nestjs/config`. `AppConfigService` exposes synchronous getters, and every consumer (`SessionService`, `PluginRegistryClient`, `UpdateCheckService`, `EmailChannel.isEnabled()`, `MailService`) reads them synchronously.
- `app.module.ts` imports `MailModule` only when `process.env.MAIL_ENABLED === "true"`, and `notification.module.ts` registers `EmailChannel` only when `NOTIFICATION_EMAIL_ENABLED === "true"`. Both checks run at import time, before DI exists.
- `SmtpMailTransport` and `S3StorageService` copy their config in the constructor. The nodemailer transporter is created once.
- `PluginRegistryClient` caches the index under `plugin-registry:<repo>:<kind>`, so a repo change already misses the cache, but a token change does not.
- `PrismaModule` and `AppConfigModule` are `@Global()`. `EventEmitterModule` is loaded and `@OnEvent` is already used.
- DTOs use `createZodDto(schema)` from `nestjs-zod`, which takes one fixed schema per route.
- `SystemController` (`/system`, `@Roles("ADMIN")`) exists from `add-update-check`.
- Swarm and Compose run the API with `replicas: 1`.

## Goals / Non-Goals

**Goals:**
- Keep consumer reads synchronous and free, so moving a value from env to settings changes one getter and no call signatures.
- One registry in contracts that drives API validation, defaults, secret handling, and the panel forms.
- A write is visible to the next read in the same process, with no restart and no polling.

**Non-Goals:**
- Cross-replica invalidation. One replica is the supported topology today.
- Settings history, audit log, or per-field `updatedBy`. The row records only the last editor.
- Key rotation tooling. An admin re-enters secrets after changing the key.
- Moving storage connection, Redis, or other infrastructure values.

## Decisions

### D1. Registry of groups in contracts

`packages/contracts/src/system/settings.schema.ts` exports `SYSTEM_SETTINGS`, an `as const` object keyed by group. Each entry has the group's Zod object schema (with defaults and `.superRefine` cross-field rules) and its list of secret field names. `SystemSettingGroup` is `keyof typeof SYSTEM_SETTINGS`, and `systemSettingGroupSchema` is the `z.enum` of the keys. The same file derives:

- the resolved read shape, with secret fields replaced by `secretStateSchema` (`{ state: "unset" | "set" | "unreadable" }`),
- a patch schema per group: strict, non-empty partial, where secret fields accept `string | null`,
- `systemSettingsResponseSchema`: `{ settings, secretsWritable, runtime }`.

*Alternatives:* a TypeScript `enum` (not Zod-first, not erasable syntax) and a Prisma enum on `key` (each new group would need a migration). `user_preferences.key` is `VarChar(120)` for the same reason.

### D2. One row per group

A group is stored as one JSON object in one row. A write is one upsert, so the "mail settings come from one place" rule holds automatically. Cross-field rules (`host` required when enabled, idle hours within TTL) are one `.superRefine` per group, moved over from `env.schema.ts`.

Resolution parses the stored JSON with the group schema, so fields missing from an old row pick up their Zod defaults. When parsing fails, the group falls back to its defaults and only the group key is logged.

*Alternative:* one row per key, like `user_preferences`. That needs a transaction for each group write, all-or-nothing resolution for mail, and spreads cross-field validation across rows.

### D3. Memory snapshot loaded at boot, written through

```
                 boot                                   PATCH /system/settings/:group
                  |                                                |
                  v                                                v
   +--------------------------------+          +-------------------------------------+
   | SystemSettingsService          |          | 1. parse body with patch schema     |
   |  onModuleInit:                 |          | 2. merge over resolved group        |
   |   findMany(system_settings)    |          |    (secrets: str=set, null=clear,   |
   |   for each group: parse/decrypt|          |     omitted=keep ciphertext)        |
   |   --> Map<group, Resolved>     |<---------+ 3. validate merged with group schema|
   +---------------+----------------+  replace | 4. encrypt new secrets              |
                   |                   entry   | 5. upsert row (updatedById)         |
                   | get(group): sync          | 6. replace Map entry                |
                   v                           | 7. emit system-settings.changed     |
   SessionService  MailTransport  RegistryClient   UpdateCheck  S3Storage  EmailChannel
```

`SystemSettingsModule` is `@Global()`. Its service loads every row in `onModuleInit` and keeps resolved, decrypted values in a `Map`. `get(group)` is synchronous. A write updates the database first and then the `Map`. If the upsert throws, memory is untouched.

The snapshot holds decrypted secrets in process memory, which is no worse than the env vars it replaces. The redacted read shape is computed from the snapshot plus a per-secret state, so the controller never sees plaintext.

*Alternative:* read the row on every use. That would make `EmailChannel.isEnabled()` and the session getters async and add a query to every authenticated request (idle sliding reads the TTL).

### D4. Change event for consumers that hold derived state

After a write the service emits `system-settings.changed` with `{ group }` on the existing event emitter.

- `PluginRegistryClient` clears its index cache on `plugins`. Repo changes already miss the cache because the repo is in the key, but token changes do not.
- `SmtpMailTransport` closes its transporter on `mail` and builds a new one on the next send.

Consumers without derived state (sessions, update check, presign, appName, email channel) call `get()` when they use the value and do not listen.

*Alternative for mail:* compare a fingerprint of the SMTP fields on every send. That works without events, but the event keeps the rebuild in one place and lets the old pool be closed.

### D5. Mail always loaded

`MailModule` is imported unconditionally, and `NotificationModule` always registers `EmailChannel`. `MailService.send` checks `get("mail").enabled` and throws `MAIL_DISABLED` before touching the transport. `SmtpMailTransport` builds its nodemailer transporter lazily. `EmailChannel.isEnabled()` returns `notificationEnabled (env) && notifications.emailEnabled && mail.enabled`. The BullMQ wiring in `NotificationModule` stays gated by `NOTIFICATION_ENABLED`, because it is infrastructure.

The test endpoint `POST /system/settings/mail/test` sends a fixed template to the caller's email. It maps transport errors to `502 MAIL_SEND_FAILED`, using the existing sanitised error detail.

### D6. Secret encryption

```
 SETTINGS_ENCRYPTION_KEY (>= 32 chars, env)
        |
        v  HKDF-SHA256(info="abinest/system-settings/v1")
   32-byte data key ----------------------> kid = hex(sha256(data key))[0..8]
        |
        v  AES-256-GCM, random 12-byte IV per write
 stored field: { "$enc": { "v": 1, "kid": "3fa1c09b", "iv": "...", "tag": "...", "ct": "..." } }
```

Decryption with a missing key, a different `kid`, or a failed GCM tag check yields the `unreadable` state. Consumers then see `undefined`. Writing a string secret without a key throws `SETTINGS_SECRET_KEY_MISSING` (422). `null` removes the field and needs no key. Only `node:crypto` is used, so there is no new dependency.

*Alternative:* derive the key from `JWT_ACCESS_SECRET`. Rejected: rotating the CSRF secret would silently break SMTP and the registry token.

### D7. Patch validation per group

`nestjs-zod` DTOs have one fixed schema per route. The controller takes `@Param("group")` and an untyped body. The service resolves the group with `systemSettingGroupSchema` (an unknown group gives `404 NOT_FOUND`) and parses the body with that group's patch schema. Zod errors are converted through the same formatter the global validation pipe uses, so the `422 VALIDATION_FAILED` body is identical to every other route.

The notifications rule (needs env `NOTIFICATION_ENABLED` and `mail.enabled`) depends on runtime state, not only on the payload. So it is checked in the service after the schema parse, not in the contract schema.

### D8. Panel page

`SystemSettingsView.vue` on route `settings` with `meta.requiresRole: "ADMIN"`, plus a Settings destination in the admin section of `UserMenu.vue`. One `useQuery` loads `GET /system/settings`. Each tab owns a form whose initial value is the resolved group. Save computes a diff against that value and sends one `PATCH` per changed group. The General tab can span `general` and `storage`, and the Email tab can span `mail` and `notifications`. Forms validate with the contract patch schemas before sending, following the existing "forms block invalid contract input" pattern. The tab key lives in the route query (`?tab=email`). Naive UI `NTabs`, `NForm`, `NInputNumber`, and `NSwitch` are used, with no custom styling beyond the existing layout tokens.

## Risks / Trade-offs

- [Upgrading silently turns off mail and drops a private registry token] → Accepted as a breaking change. The release notes and the `abinest/docs` upgrade page say which tabs to fill in. Mail was already off by default, so only instances that configured SMTP are affected.
- [The snapshot goes stale on a second API replica] → One replica is the supported topology. If scaling out is added later, the change event can be fanned out over the optional Redis adapter. Recorded as a non-goal.
- [Decrypted secrets live in process memory] → Same exposure as the env vars they replace. They are never serialised into responses or logs, and the redacted shape is built without them.
- [Lowering session TTLs does not shorten existing sessions] → Existing `expiresAt` values are kept. New logins and the next idle slide use the new values. The Authentication tab says so.
- [Losing `SETTINGS_ENCRYPTION_KEY` makes secrets unreadable] → Reads keep working and report `unreadable`. The panel asks for re-entry. No data loss beyond the secret itself.
- [`add-update-check` is not archived yet] → This change modifies its `system-update-check` delta. Archive `add-update-check` first, then this change.

## Migration Plan

1. Create the `SystemSetting` migration with `pnpm --filter @abinest/api db:create-migration`. Deploy applies it with `db:deploy` as usual. The table starts empty.
2. Ship the env schema change: the migrated keys are removed and `SETTINGS_ENCRYPTION_KEY` is added. Leftover variables are ignored by Zod's default stripping.
3. Remove the variables from `.env.example`, Compose, and Swarm, add `SETTINGS_ENCRYPTION_KEY` (commented, with a generation hint), and copy the Compose and Swarm files into `abinest/docs`.
4. Operators who used mail or a registry token set `SETTINGS_ENCRYPTION_KEY`, open Settings, and re-enter the values.

Rollback: redeploying the previous image restores env-based behaviour. The `system_settings` table is ignored by the old code and can stay. Dropping it is optional.

## Open Questions

- Whether `general.appName` should also replace the hard-coded application name in the panel chrome. This can follow later without changing this change's specs.
