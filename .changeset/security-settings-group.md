---
"@abinest/contracts": minor
"@abinest/api": minor
"@abinest/panel": minor
---

**Breaking:** the `auth` and `passwordPolicy` settings groups are now one `security` group. This affects builds from `main`; neither group is in 0.1.0.

- **Values stored under `auth` and `passwordPolicy` are not carried over.** Session lifetime, email verification and the password policy start from their defaults (email verification off, passwords expire after 90 days). Set them again under Settings > Security.
- `PATCH /api/v1/system/settings/security` replaces `PATCH /api/v1/system/settings/auth` and `PATCH /api/v1/system/settings/passwordPolicy`, and `GET /api/v1/system/settings` returns `security`.
- `sessionTtlDays`, `sessionIdleHours` and `emailVerificationRequired` keep their names. The password policy fields get a `password` prefix, for example `passwordMinLength` and `passwordExpiryDays`.
- The `passwordPolicy` object in `GET /api/v1/system/public` does not change.
- `@abinest/contracts` adds `securityPasswordComplexity`.
- The panel tab Authentication is now Security (`?tab=security`).
