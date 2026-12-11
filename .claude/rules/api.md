---
paths:
  - "apps/api/**/*.ts"
  - "apps/api/prisma/**"
---

# API Conventions (NestJS + Prisma)

## Structure & DI
- One feature = one folder under `src/<feature>/` owning its `*.module.ts`, `*.controller.ts`,
  `*.service.ts`, `dto/`, and feature-local `guards/`, `decorators/`, `strategies/` as needed.
- Infrastructure integrations get their own module (`src/prisma/`, later `src/redis/`, `src/storage/`, ...).
  Truly cross-cutting concerns (global filters, interceptors, pipes) live in `src/common/`.
- Inject via constructor with `private readonly`; never `new` a service. For swappable infra
  (mail/storage), depend on an interface + injection token, not a concrete class.
- Controllers: routing, `@Body()` validation, serialization — no business logic. Services: all
  business logic, returning domain data (not HTTP concerns). Never use Prisma from a controller.
- Tests live in `apps/api/test/`, mirroring `src/` (`src/x/y.ts` -> `test/x/y.spec.ts`), never next to
  source. The suffix picks the runner: `.spec.ts` (Jest), `.integration.spec.ts` (Jest, serial),
  `.test.ts` (`node:test`, `test:plugin-host`), `.e2e-spec.ts` (`test:e2e`). Import source via
  `../../src/...`. Use the Nest `Logger` (never `console.log`); never leave a floating promise
  (lint enforces this).

## Validation & contracts (Zod-first)
- Request/response shapes, DTOs, job payloads and events are **Zod schemas**. Never hand-write a
  TS `interface` duplicating a schema — derive types with `z.infer`.
- Shapes shared with the frontend MUST live in `@abinest/contracts`; feature-only shapes may stay in the
  feature's `dto/`. Validate at the boundary (controller `@Body()`), then pass typed data inward.
- Define a Zod schema, then wrap it with `createZodDto` (nestjs-zod); the global `ZodValidationPipe`
  (registered in `main.ts`) enforces it.

```typescript
export const registerSchema = z.object({
  email: z.email(),
  password: z.string().min(8).max(128),
});
export class RegisterDto extends createZodDto(registerSchema) {}
```

- Config is a Zod schema parsed once at boot (fail-fast, `src/config/env.schema.ts`). Read config
  only through the typed `AppConfigService`; never touch `process.env` elsewhere (exception:
  `AppModule` / feature modules may gate imports on `process.env`, either
  `process.env.*_ENABLED === "true"` or, in `NotificationModule`, a non-empty `REDIS_URL`, so
  providers are never constructed when a feature is off).
- Storage is always on. `STORAGE_DRIVER` picks `fs` (default) or `s3`; the S3 connection vars are
  required only with `s3`. Feature env vars are required only when the feature uses them.
- Settings an admin changes at runtime are not env vars. They live in the system settings groups
  (registry in `@abinest/contracts`, read through `SystemSettingsService`, never cached by a
  consumer past a `system-settings.changed` event).
- `MailModule` and `NotificationModule` always load. Mail and email notifications are switched by
  the `mail` and `notifications` settings groups. In-app notifications are always on; `REDIS_URL`
  only selects the delivery backend (BullMQ queue with retries, otherwise in-process once).

## Error handling
- Errors surface through a single global exception filter — no ad-hoc error responses in
  controllers/services. Client responses use RFC 7807 `application/problem+json`:
  `{ type, title, status, detail, code, traceId }`.
- Use the shared `ErrorCode` enum from `@abinest/contracts` (frontend consumes the same codes for i18n).
  Throw typed exceptions (`AppException` / Nest `HttpException` subclasses), never plain strings; add
  the `ErrorCode` in contracts before using it.
- Never expose stack traces, SQL or internal messages in client `detail`. Log the full error with
  `traceId` server-side; return only the safe shape.

```typescript
// GOOD — typed domain error with a shared code
throw new AppException(ErrorCode.USER_NOT_FOUND, { status: 404 });

// BAD — leaks internals, no code, not translatable
throw new Error("user row missing in db");
```

## Security & auth
- Hash passwords with **argon2**; never store or log plaintext. Strip secrets before returning
  entities (e.g. drop `passwordHash` via `toPublicUser`) — never `select` a secret into a response.
- Sessions are opaque random tokens in the HttpOnly, `SameSite=Lax` `sid` cookie, persisted only as a
  SHA-256 hash (`SessionService`). Each session has an absolute and an idle expiry, and revoking one
  also drops its open sockets.
- Global guards run as `CsrfGuard`, `SessionGuard`, `RolesGuard`. Routes are authenticated by default;
  opt out of the session check with `@Public()` (CSRF still applies). A pending email verification or an
  expired password blocks a route unless it has `@AllowUnverified()` / `@AllowExpiredPassword()`. Get
  the caller via `@CurrentUser()` — never trust a user id from the body.
- CSRF is a signed double submit: state-changing requests need an allowed `Origin`/`Referer` and an
  `X-CSRF-Token` header equal to the signed `csrf` cookie. Use `@SkipCsrf()` only for callers that
  cannot hold the cookie and authenticate the request another way.
- Never use `APP_SECRET` directly. `AppConfigService.deriveKey(purpose)` gives one key per purpose; a
  new use gets its own purpose in `config/derive-key.ts`. Renaming a purpose invalidates everything
  made under it.
- Platform roles only: `User.role` (`USER`|`ADMIN`) via `@Roles(...)`. Higher ranks satisfy lower
  ones. No multi-tenancy / org membership in the template — add it per-project if needed.

## API client collection (Bruno)
- A **Bruno** collection lives at the repo root (`bruno/`) and is the source of truth for calling
  the API. When you **add or change any endpoint** (new route, method, path, request/response shape,
  auth requirement) you MUST add or update the matching `.bru` request in the same change — this is
  not optional.
- Mirror the API layout: one folder per feature (e.g. `bruno/auth/`), one `.bru` file per endpoint,
  named after the operation (e.g. `register.bru`, `login.bru`, `refresh.bru`).
- Use collection/environment variables for `baseUrl` and tokens (e.g. `{{baseUrl}}`, `{{accessToken}}`)
  — never hardcode hosts or secrets. Keep an example request body in sync with the Zod DTO.
- Deleting/renaming an endpoint means deleting/renaming its `.bru` file too.

## Prisma
- Access the DB only through the injected `PrismaService`; never instantiate `PrismaClient` directly.
  Prisma 7 connects via the `PrismaPg` driver adapter using `config.databaseUrl`. The generated client
  in `src/generated/prisma` is git/lint-ignored — do not edit it.
- Prefer the Prisma Client query API. Do not use `$queryRaw` or `$executeRaw` when `findMany`,
  `create`, `update`, `upsert`, `delete`, `groupBy`, `aggregate`, relations, or an interactive
  transaction can express the query.
- Raw SQL is a last resort for queries Prisma cannot express (row locks such as `FOR UPDATE`,
  window functions, Postgres-specific operators). Use a parameterized tagged template, keep the
  statement narrow, and add a short comment stating why the client API is insufficient. Never
  interpolate untrusted input into the SQL string.
- Schema: ids `@default(cuid())`, `createdAt`/`updatedAt` where meaningful, `@@map("...")` snake_case
  tables, `@@index` on FKs/hot lookups, `onDelete: Cascade` on ownership relations.
  `prisma-lint` (`apps/api/.prismalintrc.json`) enforces these conventions; Prettier formats
  `.prisma` via `prettier-plugin-prisma`. Both run through `pnpm lint` / `pnpm format`.
- After changing `schema.prisma`, create a migration (see below), regenerate
  (`pnpm --filter @abinest/api db:generate`), and keep `prisma-lint` passing.

### Migrations — create-only, never apply, never hand-edit
- **Never** create or write migration files by hand (`prisma/migrations/**/migration.sql`, folders, etc.).
- **Never** hand-edit a migration that already exists, including one just produced by the create-only
  script. Warnings (drift, destructive change, rename detected) do not authorize editing
  `migration.sql`. Fix the schema and generate a new migration with the create-only script.
- **Never** apply migrations. Do **not** run `db:migrate`, `db:deploy`, `db:push`, `db:reset`, or raw
  `prisma migrate dev` / `prisma migrate deploy` / `prisma db push`.
- The only way to add or change migration SQL is the create-only script:
  `pnpm --filter @abinest/api db:create-migration -- --name <name>`
- **Narrow exception — `pg_trgm` only:** After create-only generates the migration that adds GIN
  trigram indexes (`gin_trgm_ops`), you MAY add exactly one hand-edited line at the top of that
  migration's SQL: `CREATE EXTENSION IF NOT EXISTS pg_trgm;`. No other hand edits, no data SQL, and
  no other extensions. Prisma 7 create-only cannot emit extension enablement.
