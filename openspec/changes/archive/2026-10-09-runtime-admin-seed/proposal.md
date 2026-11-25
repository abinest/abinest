# Proposal

## Why

On first setup there is no platform operator who can sign in to the panel while the database is empty. Registration always creates a `USER`; there is no way to grant `ADMIN` by hand. When the application starts and there are no users at all, the system should create the system admin itself.

## What Changes

- A runtime seed service that runs at API startup and allows steps to be added later.
- First step: if the `users` table is empty, it creates a user with the `ADMIN` role. The password is hashed with argon2 and is not logged.
- The identity is read from the `ADMIN_EMAIL` and `ADMIN_PASSWORD` env variables. If the database is empty and these values are missing or invalid, startup stops.
- If the table has at least one user, the admin step writes nothing. Existing users and the public register flow do not change.
- No new HTTP endpoint.

## Capabilities

### New Capabilities

- `runtime-seed`: ordered seed steps that run at startup, and creation of the system admin on an empty database.

### Modified Capabilities

- None. The main spec inventory is empty.

## Impact

- `apps/api`: new seed module, `AppModule` registration, `env.schema.ts`, `AppConfigService`, `.env.example`.
- No Prisma schema or migration needed. `UserRole.ADMIN` already exists.
- `@abinest/contracts`, the panel and the Bruno collection do not change.
- The `db:seed` script is not wired in this change; the runtime seed is separate from the Prisma CLI seed.
