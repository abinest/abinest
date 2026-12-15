---
name: api-conventions
description: Conventions for the NestJS API in apps/api and its Bruno collection in bruno/: module structure, dependency injection, Zod validation, configuration, errors, auth, and keeping a .bru request for every endpoint. Use when writing, changing or reviewing code under apps/api/src or apps/api/test, when adding, changing, renaming or removing an API endpoint (route, method, path, request or response shape, auth requirement), or when editing files under bruno/. Does not cover Prisma schema, queries or migrations (prisma-conventions).
---

# API conventions (NestJS)

## Structure and DI

- One feature is one folder under `src/<feature>/` that owns its `*.module.ts`, `*.controller.ts`, `*.service.ts`, `dto/`, and feature-local `guards/`, `decorators/` and `strategies/` as needed.
- Infrastructure integrations get their own module (`src/prisma/`, `src/redis/`, `src/storage/`, ...). Truly cross-cutting concerns (global filters, interceptors, pipes) live in `src/common/`.
- Inject through the constructor with `private readonly`; never `new` a service. For swappable infrastructure (mail, storage), depend on an interface and an injection token, not a concrete class.
- Controllers handle routing, `@Body()` validation and serialization, and hold no business logic. Services hold all business logic and return domain data, not HTTP concerns. Never use Prisma from a controller.
- Tests live in `apps/api/test/`, mirroring `src/` (`src/x/y.ts` → `test/x/y.spec.ts`), never next to the source. The suffix picks the runner: `.spec.ts` (Jest), `.integration.spec.ts` (Jest, serial), `.test.ts` (`node:test`, `test:plugin-host`), `.e2e-spec.ts` (`test:e2e`). Import source through `../../src/...`.
- Log with the Nest `Logger`.

## Validation and contracts (Zod first)

- Request and response shapes, DTOs, job payloads and events are Zod schemas. Never hand-write a TypeScript `interface` that duplicates a schema; derive types with `z.infer`.
- Shapes shared with the panel MUST live in `@abinest/contracts`; feature-only shapes may stay in the feature's `dto/`. Validate at the boundary (controller `@Body()`), then pass typed data inward.
- Define a Zod schema, then wrap it with `createZodDto` (nestjs-zod); the global `ZodValidationPipe` registered in `main.ts` enforces it.

```typescript
export const registerSchema = z.object({
  email: z.email(),
  password: z.string().min(8).max(128),
});
export class RegisterDto extends createZodDto(registerSchema) {}
```

## Configuration

- Config is a Zod schema parsed once at boot, failing fast (`src/config/env.schema.ts`). Read config only through the typed `AppConfigService`; never touch `process.env` elsewhere. Exception: `AppModule` and feature modules may gate imports on `process.env`, either `process.env.*_ENABLED === "true"` or, in `NotificationModule`, a non-empty `REDIS_URL`, so providers are never constructed when a feature is off.
- Storage is always on. `STORAGE_DRIVER` picks `fs` (default) or `s3`; the S3 connection variables are required only with `s3`. Feature variables are required only when the feature uses them.
- Settings an admin changes at runtime are not environment variables. They live in the system settings groups (registry in `@abinest/contracts`, read through `SystemSettingsService`, never cached by a consumer past a `system-settings.changed` event).
- `MailModule` and `NotificationModule` always load. Mail and email notifications are switched by the `mail` and `notifications` settings groups. In-app notifications are always on; `REDIS_URL` only selects the delivery backend (BullMQ queue with retries, otherwise in-process once).
- A new or changed environment variable affects the docs; run the `check-docs-impact` skill.

## Error handling

- Errors surface through a single global exception filter; no ad-hoc error responses in controllers or services. Client responses use RFC 7807 `application/problem+json`: `{ type, title, status, detail, code, traceId }`.
- Use the shared `ErrorCode` enum from `@abinest/contracts` (the panel maps the same codes to i18n). Throw typed exceptions (`AppException` or Nest `HttpException` subclasses), never plain strings; add the `ErrorCode` in contracts before using it.
- Never expose stack traces, SQL or internal messages in the client `detail`. Log the full error with `traceId` on the server; return only the safe shape.

```typescript
// GOOD: typed domain error with a shared code
throw new AppException(ErrorCode.USER_NOT_FOUND, { status: 404 });

// BAD: leaks internals, no code, not translatable
throw new Error("user row missing in db");
```

## Security and auth

- Hash passwords with argon2; never store or log plaintext. Strip secrets before returning entities (for example drop `passwordHash` through `toPublicUser`); never `select` a secret into a response.
- Sessions are opaque random tokens in the HttpOnly, `SameSite=Lax` `sid` cookie, persisted only as a SHA-256 hash (`SessionService`). Each session has an absolute and an idle expiry, and revoking one also drops its open sockets.
- Global guards run as `CsrfGuard`, `SessionGuard`, `RolesGuard`. Routes are authenticated by default; opt out of the session check with `@Public()` (CSRF still applies). A pending email verification or an expired password blocks a route unless it has `@AllowUnverified()` or `@AllowExpiredPassword()`. Get the caller with `@CurrentUser()`; never trust a user id from the body.
- CSRF is a signed double submit: state-changing requests need an allowed `Origin`/`Referer` and an `X-CSRF-Token` header equal to the signed `csrf` cookie. Use `@SkipCsrf()` only for callers that cannot hold the cookie and authenticate the request another way.
- Never use `APP_SECRET` directly. `AppConfigService.deriveKey(purpose)` gives one key per purpose; a new use gets its own purpose in `config/derive-key.ts`. Renaming a purpose invalidates everything made under it.
- Platform roles only: `User.role` (`USER` | `ADMIN`) through `@Roles(...)`. Higher ranks satisfy lower ones. No multi-tenancy or organization membership.

## Bruno collection

`bruno/` is the source of truth for calling the API. An endpoint change is not done until its request is.

- Adding or changing an endpoint (route, method, path, request or response shape, auth requirement) adds or updates its `.bru` request in the same change. Removing or renaming an endpoint removes or renames its file.
- One folder per feature with a `folder.bru`, one file per operation, named after it (`login.bru`, `password-change.bru`). A failure case worth keeping gets its own file with a suffix (`update-me-status-invalid.bru`).
- Use `{{baseUrl}}` and the variables in `bruno/environments/Local.bru`; never hardcode a host, id or secret. Requests run on the session cookie from `auth/login.bru`. State-changing requests send `X-CSRF-Token: {{csrfToken}}`, which `auth/csrf.bru` and `auth/login.bru` set.
- Keep the example body in step with the Zod schema. Assert the status in `tests`, and the `code` on error cases. Put caller-visible behaviour (limits, side effects) in a `docs` block.
