# Design

## Context

See proposal.md for motivation and the delta specs for behaviour.

- **Settings:** `SystemSettingsService.get` reads an in-memory snapshot synchronously. Groups are defined once in the `SYSTEM_SETTINGS` registry in `@abinest/contracts`, which derives the patch, resolved and response schemas. On boot the service loads only the known group keys, so an older API ignores an `access` row.
- **Registration:** `AuthService.register` lowercases the email, rejects one in use with `AUTH_EMAIL_IN_USE`, creates the user and issues a session. No registration requirement exists in any main spec.
- **Join token status:** `joinTokenStatus` and `expiresAtFor` in `apps/api/src/projects/join-token.ts` are pure functions. Status is derived from `revokedAt` and `expiresAt` in four places: list, revoke, preview (`findActiveToken`) and accept. `toJoinToken` returns the stored `expiresAt`.
- **Project creation:** `ProjectsService.create` receives only the caller id. `AuthUser` from the session guard carries the platform `role`.
- **Panel:**
  - `usePublicSettings` reads `GET /system/public` and refreshes it on window focus.
  - `useSettingsSave` invalidates the public query after saving `general`, `calls` or `files`.
  - The join screen sends visitors to sign-in or sign-up with `redirect=/join/:token`. The sign-in page forwards `redirect` to its sign-up link.
  - The invite dialog (`ProjectInviteDialog.vue`) is the only place a token is created. It is opened from the directory tree and the members screen.
  - Project creation is offered in the project list, `/projects/new` and `SetupGuide.vue`.
- **Pre-existing mismatch:** `listJoinTokens` filters out revoked tokens, but the `project-join-link` spec lists them. This change keeps that requirement text and does not change the filter.

## Goals / Non-Goals

**Goals:**

- The API checks every access rule, so direct requests behave the same as the panel.
- One function computes a token's effective expiry, and every read uses it.
- Join link durations are ordered in one place that both the API and the panel use.

**Non-Goals:**

- Moving join token reads behind a new service shared by the auth and projects modules.
- Gating `/projects/new` in the router. The guard would have to wait for public settings before every navigation.
- Fixing the revoked token listing mismatch.

## Decisions

### One `access` group in the existing registry

The four fields go into a new `access` entry of `SYSTEM_SETTINGS`. Its defaults match today's behaviour, so the derived schemas, the admin API and the snapshot need no new code paths.

`allowedEmailDomains` follows the `allowedExtensions` pattern:
- a nullable array with `min(1)`, `max(100)` and a uniqueness refine;
- each entry checked by `allowedEmailDomainSchema`, a lowercase hostname regex with two or more labels and at most 253 characters.

The schema validates and does not transform. The panel normalizes input, as it does for extensions, so the API never silently rewrites what an admin sent.

Alternatives considered:
- Spreading the fields over `auth` and a new `projects` group. The issue and the panel present them as one topic, and one group means one Save.
- Storing domains with a leading `@`. Matching is simpler on the bare domain.

### Durations ordered in the contracts

`@abinest/contracts` exports:
- `JOIN_TOKEN_DURATION_MS`: `null` for `unlimited`, milliseconds otherwise;
- `isJoinTokenDurationAllowed(duration, max)`;
- `allowedJoinTokenDurations(max)`, in the dialog's display order.

`unlimited` counts as the longest duration. The API's `expiresAtFor` and the panel dialog both use these. Neither keeps its own table.

### Effective expiry is computed, never stored

`join-token.ts` gains `effectiveExpiresAt(token, max)`. It returns the earlier of `token.expiresAt` and `createdAt + max`, or `expiresAt` when `max` is `unlimited`.

`joinTokenStatus(token, now, max)` compares `now` with that value. `toJoinToken` takes the effective expiry, so the list, create and revoke responses show the date the link really stops working.

Every caller passes `settings.get("access").maxJoinLinkDuration`. These are the four existing call sites and registration.

Alternatives considered:
- Writing a shorter `expiresAt` when the limit changes. It needs a bulk update and cannot be undone when the limit is relaxed.
- Applying the limit only to new links. The user rejected this because old unlimited links would stay open registration keys.

### Registration checks inside `AuthService.register`

`AuthService` injects `SystemSettingsService`. Before the existing email lookup it:

1. checks `registration`;
2. checks the join token, in `invitation` mode only;
3. checks the email domain.

The token check reads `prisma.joinToken.findUnique({ where: { token } })` and applies the pure `joinTokenStatus` from `projects/join-token.ts`. Importing a pure function adds no module dependency between `AuthModule` and `ProjectsModule`.

The domain is the lowercased text after the last `@`. `registerSchema` gains `joinToken: z.string().min(1).max(256).optional()`.

The bootstrap seed and plugin persona creation write users with Prisma directly, so they never reach these checks.

Alternatives considered:
- Calling `ProjectsService.previewJoinToken`. It would couple the two modules and return project data that registration does not need.
- A guard or interceptor on the route. The checks need the parsed body and a fixed order with the email lookup.

```mermaid
flowchart TD
  R["POST /auth/register<br/>{ email, password, name?, joinToken? }"] --> V{"body valid?"}
  V -- no --> E422["422 VALIDATION_FAILED"]
  V -- yes --> S[("settings snapshot<br/>access")]
  S --> M{"registration"}
  M -- closed --> C["403 REGISTRATION_CLOSED"]
  M -- invitation --> T{"joinToken sent?"}
  T -- no --> I["403 REGISTRATION_INVITE_REQUIRED"]
  T -- yes --> J[("join_tokens<br/>findUnique by token")]
  J --> JS{"joinTokenStatus with<br/>maxJoinLinkDuration"}
  JS -- missing --> NF["404 JOIN_TOKEN_NOT_FOUND"]
  JS -- revoked or expired --> IN["409 JOIN_TOKEN_INACTIVE"]
  JS -- active --> D
  M -- open --> D{"allowedEmailDomains null<br/>or domain listed?"}
  D -- no --> DN["422 EMAIL_DOMAIN_NOT_ALLOWED"]
  D -- yes --> U[("users<br/>findUnique by email")]
  U -- exists --> EU["409 AUTH_EMAIL_IN_USE"]
  U -- new --> OK["create user + session<br/>201"]
```

### Project creation checked in the service

`ProjectsController.create` passes the caller's `role` to `ProjectsService.create`. The service rejects the call before the slug loop when `projectCreation` is `admins` and the role is not `ADMIN`.

Body validation runs first in the pipe. A restricted user who sends an invalid body therefore gets `422` before `403`. The spec does not fix this order.

### Public settings gain an explicit `access` subset

`SystemPublicService.read` picks `registration`, `projectCreation` and `maxJoinLinkDuration` by name, following the existing rule of never spreading a group. `publicSettingsSchema` gains `access` built from the same field schemas.

### Panel reads the public subset and lets the API decide when unknown

`usePublicSettings` exposes `access`. While the read is pending or has failed, the panel behaves as if the defaults applied. The API then rejects a disallowed action with a translated message.

The alternative was to hide sign-up until the read succeeds. That would hide sign-up on an open instance whenever the API is briefly unreachable.

`useSettingsSave` also invalidates the public query after an `access` save, so the admin's own panel updates at once.

| Surface | Rule |
|---|---|
| Sign-in page | Shows sign-up when `open`, or `invitation` with a `/join/:token` redirect |
| Join screen | Shows sign-up unless `closed` |
| Registration page | Reads the token from the redirect with a `joinTokenFromRedirect` helper and sends it. Without one in `invitation` or `closed`, shows a translated explanation and no form |
| Project list | Hides creation when restricted |
| `/projects/new` | Replaces the route with the project list when restricted |
| `SetupGuide.vue` | Shows an invitation hint instead of the project form when restricted |
| Invite dialog | Builds options from `allowedJoinTokenDurations` and preselects `7d` or the longest allowed |

`ExtensionListEditor.vue` takes its normalizer, schema, maximum and message keys as props, so the Access tab reuses it for domains. A second near-identical component was the alternative.

The Access tab is a new `AccessSettingsTab.vue` placed after General.

## Risks / Trade-offs

- **[Every project admin can invite]** In `invitation` mode any project admin can let new people register. → The Access tab and the docs say so. Restricting this to platform admins is out of scope.
- **[Domain list is not proof of ownership]** Registration does not verify email addresses. → The Access tab and the docs say so.
- **[Relaxing the limit restores links]** Links that only the limit expired work again. → This is specified. An admin who wants a link gone for good revokes it.
- **[Stale panel state]** A panel can show an action that a new setting has just forbidden. → The API rejects the action with a translated message, and public settings refresh on window focus.
- **[Settings on several API instances]** The `access` group uses the same snapshot and change event as the other groups, so it has the same behaviour across instances.

## Migration Plan

- No migration. The `access` row appears on the first save.
- With no row, every default matches the previous behaviour.
- Rollback to an older version is safe: it ignores the unknown `access` key, and `join_tokens` rows were never rewritten.

## Manual verification

- Sign-in page in each registration mode, with and without arriving from a join link.
- The join screen in `closed` mode offers only sign-in.
- Registration in `invitation` mode from a join link returns to the join screen. Joining still needs the Join action.
- With `projectCreation` `admins`:
  - a `USER` sees no create action in the project list;
  - opening `/projects/new` lands on the list;
  - the setup guide shows the invitation hint.
- The invite dialog with `maxJoinLinkDuration` `1d` offers `1d` and `1h`, with `1d` selected.
- Access tab:
  - defaults on a fresh install;
  - domain entry normalization;
  - empty list blocked;
  - explanation texts in English and Turkish.
