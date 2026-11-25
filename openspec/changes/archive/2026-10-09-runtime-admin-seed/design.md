# Design

## Context

`User.role` is already `USER | ADMIN`. `AuthService.register` does not assign a role; a new row defaults to `USER` and the password is hashed with argon2. `apps/api/package.json` has a `db:seed` script, but `prisma.config.ts` does not bind a seed. Env is parsed in one place with Zod (`env.schema.ts`) and read through `AppConfigService`. `PrismaModule` is global and connects in `onModuleInit`. See proposal.md.

## Goals / Non-Goals

**Goals:**

- Ordered seed steps run at startup, before traffic is accepted.
- The first step creates a single `ADMIN` if the user table is empty.
- A new step can be added to the list without changing existing steps.

**Non-Goals:**

- Hooking the Prisma CLI seed, demo data or the `db:seed` script.
- Creating an admin through `AuthService.register` or issuing tokens.
- Extra env variables such as `ADMIN_NAME`.
- Schema or migration changes.

## Decisions

### Runtime seed, not the Prisma CLI

The seed runs in the Nest lifecycle. `SeedModule` is imported into `AppModule`. Because `SeedService` depends on `PrismaService`, `onModuleInit` runs after Prisma's `$connect` finishes and before `listen`.

Alternative: `prisma db seed`. It is a separate command, does not run at startup, and does not carry the "first boot, empty table" rule.

### Ordered list of steps

Each step has a `name` and a `run()`. `SeedModule` builds the steps as an ordered array and gives it to `SeedService`. A new step is a new provider plus one line in the array. A step knows its own idempotency rule; the runner only applies the order and lets errors bubble up.

Alternative: scan at every startup with reflection. The order would be unclear.

### Admin identity from env, conditionally required

`ADMIN_EMAIL` and `ADMIN_PASSWORD` are optional in the schema (empty string becomes `undefined`). If neither is set, parsing succeeds. If one is set, both are required: the email uses `z.email()`, the password uses `min(8).max(128)`, the same limits as register. Invalid or partial configuration stops startup in Zod.

If the user count is zero and neither is set, the admin step stops startup with an error. If the table has users, an unset env lets the admin step pass.

Values are read through `AppConfigService`. `process.env` is not used inside the seed.

### Direct Prisma write

The admin step calls `prisma.user.create`. The email is lowercased with `toLowerCase()`. `role` is set explicitly to `ADMIN`. `emailVerified` is written as true; login does not check this field today, and a later verification gate should not lock out the only operator. `name` stays null; no separate env was requested.

`argon2.hash` is the same library the auth service uses. `register` issues tokens and leaves the role as `USER`, so it is not reused.

The creation log includes the email, never the password.

### Concurrent startup

If two processes insert the same email, the unique constraint fails for one of them (Prisma `P2002`). That error is swallowed and the step succeeds if a user with that email now exists. Any other unique violation, or an error with no row present, stops startup.

## Risks / Trade-offs

- [The empty-table rule means that if all users are deleted, the next startup recreates the admin] → Intentional. The step writes nothing while an existing row is present.
- [Two processes with different `ADMIN_EMAIL` values see an empty table and create two admins] → The same env variable is expected. The spec reduces this to one row for the same email.
- [Between the count and the insert, a user with another email may sign up, and an admin may still be created] → The seed runs before traffic. The accepted window is narrow.
- [The admin password stays in env] → It is not logged. `.env.example` uses a placeholder; the real value is not committed.

## Migration Plan

1. Before the first start on an empty database, set `ADMIN_EMAIL` and `ADMIN_PASSWORD`.
2. On a populated database the variables are optional; startup does not add an admin.
3. Rollback: removing the seed module is enough. An admin row that was already created stays; the schema did not change, so no migration rollback is needed.
