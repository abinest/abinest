# Design

## Context

See proposal.md (Why). Constraints from the current code:

- `env.schema.ts` is parsed once at boot by `@nestjs/config`. `AppConfigService` exposes synchronous getters, and every consumer (`SessionService`, `PluginRegistryClient`, `UpdateCheckService`, `EmailChannel.isEnabled()`, `MailService`) reads them synchronously.
- `app.module.ts` imports `MailModule` only when `process.env.MAIL_ENABLED === "true"`, and `notification.module.ts` registers `EmailChannel` only when `NOTIFICATION_EMAIL_ENABLED === "true"`. Both checks run at import time, before DI exists.
- `SmtpMailTransport` and `S3StorageService` copy their config in the constructor. The nodemailer transporter is created once.
- `PluginRegistryClient` caches the index under `plugin-registry:<repo>:<kind>`, so a repo change already misses the cache, but a token change does not.
- `PrismaModule` and `AppConfigModule` are `@Global()`. `EventEmitterModule` is loaded and `@OnEvent` is already used.
- `NotificationService.notify()` stores the notification and one delivery row per channel, then enqueues one BullMQ job per delivery. `NotificationModule` wires BullMQ only when `NOTIFICATION_ENABLED` is set, and `notify()` and the list calls no-op without it. The in-app channel does nothing on send (the row is the notification) and the panel polls the list every 60 seconds, so in-app delivery needs neither Redis nor a worker. `MentionNotifier` and `ProjectNotifier` pass `channels: [in_app]` and tolerate `NOTIFICATION_QUEUE_FAILED`.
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
   SessionService  MailTransport  RegistryClient   UpdateCheck   EmailChannel
```

`SystemSettingsModule` is `@Global()`. Its service loads every row in `onModuleInit` and keeps resolved, decrypted values in a `Map`. `get(group)` is synchronous. A write updates the database first and then the `Map`. If the upsert throws, memory is untouched.

The snapshot holds decrypted secrets in process memory, which is no worse than the env vars it replaces. The redacted read shape is computed from the snapshot plus a per-secret state, so the controller never sees plaintext.

*Alternative:* read the row on every use. That would make `EmailChannel.isEnabled()` and the session getters async and add a query to every authenticated request (idle sliding reads the TTL).

### D4. Change event for consumers that hold derived state

After a write the service emits `system-settings.changed` with `{ group }` on the existing event emitter.

- `PluginRegistryClient` clears its index cache on `plugins`. Repo changes already miss the cache because the repo is in the key, but token changes do not.
- `SmtpMailTransport` closes its transporter on `mail` and builds a new one on the next send.

Consumers without derived state (sessions, update check, appName, email channel) call `get()` when they use the value and do not listen.

*Alternative for mail:* compare a fingerprint of the SMTP fields on every send. That works without events, but the event keeps the rebuild in one place and lets the old pool be closed.

### D5. Mail always loaded

`MailModule` is imported unconditionally, and `NotificationModule` always registers `EmailChannel`. `MailService.send` checks `get("mail").enabled` and throws `MAIL_DISABLED` before touching the transport. `SmtpMailTransport` builds its nodemailer transporter lazily. `EmailChannel.isEnabled()` returns `notifications.emailEnabled && mail.enabled`, and `notify()` uses the same predicate to decide whether to create an email delivery (see D9).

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

The notifications rule (`emailEnabled` needs `mail.enabled`) depends on another group's stored state, not only on the payload. So it is checked in the service after the schema parse, not in the contract schema.

### D8. Panel page

`SystemSettingsView.vue` on route `settings` with `meta.requiresRole: "ADMIN"`, plus a Settings destination in the admin section of `UserMenu.vue`. One `useQuery` loads `GET /system/settings`. Tabs are General, Email, Notifications, Plugins, and About. Every settings group owns one form, whose initial value is the resolved group; General holds three of them (`general`, `auth`, `updates`). Each group renders as a section: a title and explanation beside a card, with that form's actions in the card footer. Save computes a diff against that value and sends one `PATCH` with the changed fields. Email (`mail`) and Notifications (`notifications`) are separate tabs. Forms validate with the contract patch schemas before sending, following the existing "forms block invalid contract input" pattern. The tab key lives in the route query (`?tab=email`). Naive UI `NTabs`, `NForm`, `NInputNumber`, and `NSwitch` are used, with no custom styling beyond the existing layout tokens.

### D9. Notifications always on, delivered by queue or in-process

`NOTIFICATION_ENABLED` did two jobs: it wired Redis and the worker at import time, and it switched the feature on. The second job goes away. The first becomes "is `REDIS_URL` set".

```
 notify(input)                       (no channels in the input)
   |
   +--> channels = [in_app] + [sms if NOTIFICATION_SMS_ENABLED]
   |               + [email if mail.enabled && notifications.emailEnabled]
   +--> persist notification + one delivery row per channel (always)
   |
   +--> NotificationDispatcher.dispatch(deliveries)
          |
          +-- REDIS_URL set ----> await queue.add(...) per delivery      (retries, as today)
          |                       queue rejects -> NOTIFICATION_QUEUE_FAILED (caller tolerates)
          |
          +-- REDIS_URL unset --> void runInBackground(deliveries)       (notify() returns first)
                                   each delivery: DeliveryRunner.run(id), once, no retries
                                   failure -> row FAILED + error, logged, never thrown
```

- **`DeliveryRunner`** takes the body of today's `NotificationProcessor.process` (load rows, skip when already `SENT`, find the adapter, fail the delivery when the adapter is disabled, send, mark `SENT`, or mark `FAILED` and rethrow). The processor becomes a thin BullMQ wrapper around it, and the in-process path calls it directly and swallows the rethrow. Both paths share one definition of "delivered".
- **Module wiring.** `NotificationModule` imports `BullModule` only when `REDIS_URL` is non-empty, which is the same import-time gate the module uses today, and always registers `ChannelRegistry`, all channel adapters, and the dispatcher. The dispatcher takes the queue as `@Optional()`, as `NotificationService` does today.
- **SMS.** `ChannelRegistry.enabledChannels()` returns every adapter whose `isEnabled()` is true, so `NOTIFICATION_SMS_ENABLED=true` adds an SMS delivery. The adapter is still a stub that logs and ends as `SENT`. `AppConfigService.notification` (which asserted the old flag) is replaced by a plain `notificationSmsEnabled` getter, and the env rules that tied SMS and Redis to `NOTIFICATION_ENABLED` are dropped.
- **Callers.** `channels` leaves `notifyInputSchema`, and `MentionNotifier` and `ProjectNotifier` stop passing it. No plugin SDK API exposes `notify`.
- **Runtime block.** `runtime.notificationsEnabled` becomes `runtime.notificationBackend: "redis" | "in-process"`.

*Alternatives:*
- Keep `NOTIFICATION_ENABLED` and add a "no Redis" mode behind it: two flags that must agree, and the default install would still show an empty bell.
- Let callers keep choosing channels: mentions would never be emailed, and the email toggle would do nothing for them.
- A `notifications.enabled` setting: in-app needs no infrastructure, so there is nothing for an admin to switch.

## Risks / Trade-offs

- [Upgrading silently turns off mail and drops a private registry token] → Accepted as a breaking change. The release notes and the `abinest/docs` upgrade page say which tabs to fill in. Mail was already off by default, so only instances that configured SMTP are affected.
- [The snapshot goes stale on a second API replica] → One replica is the supported topology. If scaling out is added later, the change event can be fanned out over the optional Redis adapter. Recorded as a non-goal.
- [Decrypted secrets live in process memory] → Same exposure as the env vars they replace. They are never serialised into responses or logs, and the redacted shape is built without them.
- [Lowering session TTLs does not shorten existing sessions] → Existing `expiresAt` values are kept. New logins and the next idle slide use the new values. The session fields say so.
- [Losing `SETTINGS_ENCRYPTION_KEY` makes secrets unreadable] → Reads keep working and report `unreadable`. The panel asks for re-entry. No data loss beyond the secret itself.
- [In-process delivery has no retries, and a delivery in flight when the API stops stays `PENDING`] → Accepted: in-app notifications are stored before any delivery, so nothing is lost for the inbox. Email on an instance that needs retries and durability should set `REDIS_URL`. About shows which backend is active.
- [An instance that sets `REDIS_URL` only for the realtime adapter now also starts the notification worker] → One more idle Redis connection. Accepted, because the alternative is a second flag that has to agree with `REDIS_URL`.
- [Every mention and join can now trigger an email when email delivery is on, which an admin may not expect] → The toggle is off by default and sits on the Notifications tab, with its dependency on mail stated.
- [`add-update-check` is not archived yet] → This change modifies its `system-update-check` delta. Archive `add-update-check` first, then this change.

## Migration Plan

1. Create the `SystemSetting` migration with `pnpm --filter @abinest/api db:create-migration`. Deploy applies it with `db:deploy` as usual. The table starts empty.
2. Ship the env schema change: the migrated keys are removed and `SETTINGS_ENCRYPTION_KEY` is added. Leftover variables are ignored by Zod's default stripping.
3. Remove the variables from `.env.example`, Compose, and Swarm, add `SETTINGS_ENCRYPTION_KEY` (commented, with a generation hint), and copy the Compose and Swarm files into `abinest/docs`.
4. Operators who used mail or a registry token set `SETTINGS_ENCRYPTION_KEY`, open Settings, and re-enter the values.
5. Instances that ran with `NOTIFICATION_ENABLED=false` start storing and showing in-app notifications after the upgrade. Instances that ran with it `true` and `REDIS_URL` set keep the queue. Email stops until an admin enables mail and notification email in Settings.

Rollback: redeploying the previous image restores env-based behaviour. The `system_settings` table is ignored by the old code and can stay. Dropping it is optional.

## Open Questions

- Whether `general.appName` should also replace the hard-coded application name in the panel chrome. This can follow later without changing this change's specs.
