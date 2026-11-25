# Design

## Context

See proposal.md (Why). Constraints from the current code:

- The running core version is already readable. `findPackageVersion(__dirname, "@abinest/api")` in `apps/api/src/plugins/host-versions.ts` walks up to the `@abinest/api` `package.json` from `src/`, `dist/src/`, and the image. Changesets uses `fixed: [["@abinest/*"]]`, so that version equals the release tag.
- `release.yml` pushes plain `X.Y.Z` tags and creates a GitHub Release for each one. Snapshot builds (`snapshot.yml`) carry prerelease versions.
- `PluginRegistryClient` is the existing pattern for GitHub calls: an injected `fetch` token for tests, a `User-Agent`, Zod parsing of the body, one shared in-flight request, and a last-good fallback.
- Notifications and Redis are off by default, so this design must not depend on them.
- Preferences are generic rows in `user_preferences`. `GET/PATCH /preferences` returns a strict document keyed by preference key (`userPreferencesSchema` in contracts), resolved by `preferencesFromRows`. The Preferences page builds one section per key prefix from that document, so any key it returns becomes visible to every user.
- The panel's `auth.store` holds the `PublicUser` with `role`. `AppLayout.vue` hosts the shell main area: `NLayoutContent` around the `RouterView`.

## Goals / Non-Goals

**Goals:**
- Use no storage: no table, no Redis, no timer. The check state lives in one service instance per API process.
- Keep GitHub traffic negligible and keep failures quiet.
- Reuse the existing preference document and query instead of adding a parallel preference endpoint.

**Non-Goals:**
- Applying updates, checking the panel image separately, or showing release-notes content in the panel. The banner links out.
- Flagging security releases or severity.
- Fixing the existing drift between the `user-preferences` main spec (`/auth/me/preferences`, no appearance keys) and the live `/preferences` API. That belongs in a separate change.

## Decisions

### D1. GitHub `releases/latest` as the source

Use `GET https://api.github.com/repos/abinest/abinest/releases/latest`. GitHub already excludes drafts and prereleases from this endpoint. The client still rejects a body with `draft` or `prerelease` set, for defense in depth. The tag is normalized by stripping one leading `v`, and must match a stable `X.Y.Z`.

*Alternatives:*
- GHCR or Docker Hub tags, as Dokploy does: they need digest juggling and expose no release notes URL.
- A self-hosted `version.json`, as Gitea does: a new artifact to publish and host.
- The `/releases` list: more data for nothing.

### D2. On-demand check with Nest cache state

`SystemModule` imports `CacheModule.register()`, which is the in-memory store `PluginsModule` already uses. `UpdateCheckService` keeps its state in three cache keys instead of instance fields:

| Key | Value | TTL |
|---|---|---|
| `system-update:fresh` | `{ latest, releaseUrl, checkedAt }` | 24 h |
| `system-update:last-good` | same snapshot | 0 (never expires; replaced on every success) |
| `system-update:failed` | `true` | 15 min |

On `getStatus()`:

1. If the check is disabled, `NODE_ENV=development`, or `current` has a prerelease suffix, return `unknown` with no I/O.
2. If `fresh` is cached, compare and return.
3. If `failed` is cached, return `last-good` or `unknown` without retrying. This cooldown keeps a GitHub outage from turning every admin page load into a request.
4. Otherwise start or join the in-flight lookup. On success it writes `fresh` and `last-good` and deletes `failed`. On failure it writes `failed`. Then return `last-good` or `unknown`.

`checkedAt` is stored as an ISO string, so the snapshot survives any serializing store. The cache's own expiry handles time, so the service has no clock. Tests use Jest fake timers.

The pending lookup promise is the only instance field. A promise cannot live in a cache store, and it exists only to make concurrent callers share one GitHub request, exactly like `PluginRegistryClient.inflight`.

*Alternatives:*
- Plain instance fields with timestamps: replaced at the user's request, to follow the existing cache pattern.
- A boot-time or interval check: rejected by the spec, which requires on-demand checks.

### D3. Outbound request hygiene

The fetch is injected through a `SYSTEM_UPDATE_FETCH` token that defaults to the global `fetch`. Each call has a 5 s `AbortSignal.timeout`. It sends `Accept: application/vnd.github+json`, `X-GitHub-Api-Version`, and `User-Agent: abinest-api`, and no `Authorization`. The body is parsed with a feature-local Zod schema (`tag_name`, `html_url`, `draft`, `prerelease`). Any failure is logged at `warn` with the Nest `Logger` and never surfaces to the caller.

### D4. Semver comparison in the API

`semver.gt(latest, current)` decides `available`. `semver.prerelease(current)` decides the snapshot skip. `semver` becomes a direct `@abinest/api` dependency, added with pnpm. Today only contracts depends on it.

### D5. Contracts: a `system` domain and a shared version schema

`packages/contracts/src/system/update-status.schema.ts` exports:

- `stableVersionSchema`: `X.Y.Z` with no leading zeros and no prerelease or build suffix.
- `updateStatusSchema` and `UpdateStatus`.

`preference.schema.ts` keeps `PREFERENCE_KEYS` and `defaultUserPreferences` user-only, so every panel consumer that iterates them is unchanged. It adds:

- `SYSTEM_PREFERENCE_KEYS.dismissedUpdateVersion = "system.dismissedUpdateVersion"` and `SYSTEM_PREFERENCE_KEY_LIST`.
- `userPreferencesSchema`: the key as `stableVersionSchema.nullable().optional()`. It is present for admins and absent for everyone else.
- `updatePreferencesSchema`: the key as `stableVersionSchema.optional()`.
- `isSystemPreferenceKey(key)` (`key.startsWith("system.")`), shared by the API filter and the panel.

### D5a. Role filtering in the service

There is no separate endpoint. `PreferencesController` passes the caller's `AuthUser` to `resolve(user)` and `applyPatch(user, patch)`.

- `resolve` reads `PREFERENCE_KEYS` rows, plus `SYSTEM_PREFERENCE_KEY_LIST` rows when `hasRequiredUserRole(user.role, ["ADMIN"])`. Admins get the system fields (null when missing or invalid). Non-admins never get a system key, because the query never loads those rows.
- `applyPatch` rejects any `system.*` key from a non-admin with `AppException(ErrorCode.AUTH_INSUFFICIENT_ROLE)`, the code `RolesGuard` uses, before writing anything. Otherwise it upserts the sent user keys and, for admins, the sent system keys. A mixed body from a non-admin changes no row.

The role decision lives in the service, so any future caller gets the same filtering without depending on a route guard.

*Alternatives:*
- A separate `/preferences/system` endpoint: tried, then dropped. It doubled the API surface for one key.
- Leaving system keys in the document for every role: rejected, because they would leak to non-admins and render on their Preferences page.

### D5b. Preferences page

`PreferencesView.vue` builds its sections from the keys of the document. It skips any key where `isSystemPreferenceKey` is true, so an admin's document does not create a "system" section. `PreferenceFamily.vue` iterates `PREFERENCE_KEYS`, which has no system keys, so it needs no change.

### D6. Endpoint shape

`SystemController` uses `@Controller("system")` with `@Roles("ADMIN")` on `GET update`. The controller only delegates to the service. It returns `UpdateStatus`, and the panel validates it with `updateStatusSchema`.

### D7. Panel wiring

- `api/system.api.ts` provides `systemApi.getUpdateStatus()`, parsed with `updateStatusSchema`. `queryKeys.system.update` is added.
- The `useUpdateBanner()` composable:
  - Runs `useQuery` with `enabled: isAdmin`, `staleTime: 1h`, `refetchOnWindowFocus: false`, and `retry: false`.
  - Reads the dismissed version from the existing `queryKeys.preferences` query. For an admin, that document carries `system.dismissedUpdateVersion`.
  - Exposes a `visible` computed: `status === "available" && latest !== dismissed`, with both queries loaded.
  - Runs the dismiss mutation through `preferencesApi.update`, then calls `setQueryData(queryKeys.preferences, result)`.
- `components/layout/UpdateBanner.vue` is mounted in `AppLayout.vue` directly above the `RouterView`, inside the main `NLayout`, so room views (fill layout) keep their flex sizing. It renders a non-closable `NAlert type="info"` with:
  - the text, both versions, from i18n;
  - an `NButton tag="a" text`, with `target="_blank" rel="noopener noreferrer"`, linking to the release notes;
  - an `NButton` with `loading` bound to the mutation for dismissal.

  A custom dismiss button is used instead of `NAlert`'s `closable`, because the alert must stay visible while the write is pending and after it fails. Errors render inside the alert through `useErrorMessage()`. Success uses the existing `useMessage().success` acknowledgement.

```mermaid
sequenceDiagram
    autonumber
    participant P as Panel shell (ADMIN)
    participant C as SystemController
    participant S as UpdateCheckService
    participant G as api.github.com
    participant PR as PreferencesController

    P->>PR: GET /preferences (shared query)
    PR->>PR: service: user keys + system keys if ADMIN
    PR-->>P: { ..., "system.dismissedUpdateVersion": "1.3.0" | null }
    P->>C: GET /system/update
    C->>S: getStatus()
    alt disabled / development / prerelease current
        S-->>C: { status: unknown }
    else cache fresh hit (24h TTL)
        S-->>C: compare(current, fresh)
    else cache failed hit (15 min TTL)
        S-->>C: last-good ? compare : unknown
    else refresh (shared in-flight)
        S->>G: GET /repos/abinest/abinest/releases/latest (no auth, 5s timeout)
        alt ok and stable X.Y.Z
            G-->>S: { tag_name, html_url }
            S->>S: cache.set fresh (24h), last-good (no TTL), del failed
        else error / non-2xx / invalid
            S->>S: cache.set failed (15 min), keep last-good
        end
        S-->>C: last-good ? compare : unknown
    end
    C-->>P: 200 UpdateStatus
    P->>P: visible = available && latest != dismissed
    opt admin clicks Dismiss
        P->>PR: PATCH /preferences { "system.dismissedUpdateVersion": latest }
        PR->>PR: service: AUTH_INSUFFICIENT_ROLE unless ADMIN, upsert system key
        PR-->>P: preferences document
        P->>P: setQueryData(preferences), banner hides, success message
    end
```

### D8. Configuration

`env.schema.ts` gets `UPDATE_CHECK_ENABLED: boolFromEnv("true")`. `AppConfigService` gets an `updateCheckEnabled` getter. The variable is added, commented with its default, to `apps/api/.env.example`, `infra/docker/compose/docker-compose.yml`, and `infra/docker/swarm/stack.yml`, next to the plugin registry block.

## Risks / Trade-offs

- [Each API replica keeps its own state, so N replicas mean up to N GitHub requests per day.] → This is negligible against the 60 per hour per IP unauthenticated limit. It is accepted to avoid shared storage.
- [After a restart, state is empty, and a GitHub outage at that moment hides the banner.] → The banner is a convenience. The next successful lookup restores it.
- [Products built on the template will see upstream abinest releases.] → They can set `UPDATE_CHECK_ENABLED=false` or change the repository constant in their copy. This was an explicit product decision.
- [The outbound request reveals the instance IP to GitHub.] → No token or identifiers are sent, the request runs only after an admin opens the panel, and an opt-out exists.
- [GitHub could change the endpoint or rate-limit it.] → A Zod-parsed body and the silent `unknown` fallback mean the worst case is no banner, never a broken page.

## Migration Plan

No database migration. Deploying adds the endpoint and the env var, which is enabled by default. Rolling back removes the banner. Stored `system.dismissedUpdateVersion` rows become unknown keys. The current resolver ignores unknown keys, so they are harmless and can stay.

## Manual verification

- As an admin on a production-like build with an older `@abinest/api` version, the banner shows above the page content, in both light and dark themes and in `en` and `tr`.
- In a room view, the banner does not clip the message list or the composer.
- The release notes link opens a new tab.
- Dismissing shows the busy state, then hides the banner and shows a short-lived message. Reloading does not bring it back. Another browser for the same admin shows no banner.
- A non-admin user sees no banner, and the network panel shows no `/system/update` request.
