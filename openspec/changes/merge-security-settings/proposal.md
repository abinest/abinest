# Proposal

## Why

Security settings are split across the `auth` and `passwordPolicy` groups, and the planned sign-in and
registration limits (#43) would add a third. One concern should live in one settings group before #43
builds on it. Tracks issue #53.

## What Changes

- **BREAKING**: replace the `auth` and `passwordPolicy` settings groups with one flat `security` group.
  `PATCH /system/settings/auth` and `PATCH /system/settings/passwordPolicy` give way to
  `PATCH /system/settings/security`, and `GET /system/settings` returns `security` only.
- `sessionTtlDays`, `sessionIdleHours` and `emailVerificationRequired` keep their names.
- **BREAKING**: the password policy fields get a `password` prefix: `passwordMinLength`,
  `passwordRequireUppercase`, `passwordRequireLowercase`, `passwordRequireDigit`,
  `passwordRequireSymbol`, `passwordHistoryCount`, `passwordExpiryDays`.
- Defaults, ranges and cross-field rules stay the same.
- The panel tab "Authentication" is renamed to "Security" and its URL becomes `?tab=security`. Its
  sections stay as they are.
- The `passwordPolicy` object in `GET /system/public` does not change.
- Database: no Prisma schema change, migration or backfill. The new group is stored in `system_settings`
  under the key `security`. Rows keyed `auth` or `passwordPolicy` are no longer read, so values stored
  there on builds from `main` fall back to the defaults. Neither group is in the 0.1.0 release. The delta
  specs state these data rules.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `system-settings`: the closed group set, the `security` group, its storage and its mail requirement.
- `panel-system-settings`: the Security tab and its URL.
- `password-policy`: setting field names and the group they live in.
- `public-settings`: which group the public password rules are read from.
- `email-verification`: the group that holds `emailVerificationRequired`.
- `account-registration`: the group and field names behind the password rules.
- `password-reset`: the group and field names behind the password rules.
- `user-profile`: the group behind the password rules.

## Impact

- `packages/contracts`: settings registry.
- `apps/api`: session, auth, email verification, public settings and system settings services.
- `apps/panel`: the settings tab, its three sections and the `en` and `tr` locales.
- `bruno/system`, tests, and unreleased changesets that name the old groups or tab.
- `abinest/docs`: no page names the old groups or the tab today.
- #43 (`add-sign-in-rate-limits`) is blocked by this change.
