# Tasks

## 1. Admin environment variables

- [x] 1.1 Add `ADMIN_EMAIL` and `ADMIN_PASSWORD` to `env.schema.ts`: an empty string becomes `undefined`; both missing is valid; if one is set, both are required, the email is valid and the password is 8–128 characters. Read them through `AppConfigService`. Verify these four cases in the `validateEnv` unit test.
- [x] 1.2 Add placeholder `ADMIN_EMAIL` and `ADMIN_PASSWORD` lines to `apps/api/.env.example`. Verify both keys appear in the file; do not write a real secret.

## 2. Runtime seed

- [x] 2.1 Create the step contract (`name`, `run`), the `SeedService` that runs the ordered array (`onModuleInit`), and `SeedModule` under `apps/api/src/seed/`. Add the module to the `AppModule` imports. In a unit test with two fake steps, verify that the first one writing nothing does not prevent the second from running.
- [x] 2.2 Write the system admin step: if the user count is 0 and the identity is valid, create an `ADMIN` with a lowercase email, an argon2 hash, `emailVerified: true` and `name: null`. If the count is greater than 0, write nothing. If the count is 0 and the identity is missing, stop startup. Prisma `P2002` with the same email already present makes the step succeed. Do not write the password to the log. Verify these cases with the `system-admin` unit test; check the hash with `argon2.verify`.

## 3. Verification

- [x] 3.1 Verify that `pnpm --filter @abinest/api test` and `pnpm --filter @abinest/api typecheck` pass.
