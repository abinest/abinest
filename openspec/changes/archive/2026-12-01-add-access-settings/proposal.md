# Proposal

## Why

An admin cannot control who joins an instance or what members can do. Anyone can register with any email address, every user can create projects, and a project admin can create join links that never expire (issue #34).

## What Changes

- A new `access` settings group holds four settings that apply without a restart. Every default keeps today's behaviour:
  - `registration`: `open` (default), `invitation` or `closed`.
    - `invitation`: a new account needs an active join link.
    - `closed`: no new account can be registered, not even with a join link. Existing users can still join projects through join links.
  - `allowedEmailDomains`: the email domains that may register. The default `null` allows every domain. The list also applies to registrations through a join link. It matches the whole domain after `@`, ignoring case. Existing users, the bootstrap admin and plugin persona users are not affected.
  - `projectCreation`: `everyone` (default) or `admins`. With `admins`, only users whose platform role is `ADMIN` can create projects. Existing projects and memberships do not change.
  - `maxJoinLinkDuration`: the longest join link duration a project admin may choose: `unlimited` (default), `30d`, `7d`, `1d` or `1h`.
    - The limit also applies to existing links. A link stops working at its own expiry or at its creation time plus the limit, whichever comes first.
    - The effective expiry is computed when the link is read, so no stored row changes.
    - When the limit is relaxed, a link that expired only because of the limit works again. A revoked link, or one past its own expiry, never does.
- `POST /auth/register` accepts an optional `joinToken`. The token is checked only in `invitation` mode.
  - Checks run in this order: registration mode, join token, email domain, then whether the email is in use. A rejected visitor therefore cannot learn whether an address has an account.
  - Registering does not add the user to the project. The panel returns them to the join screen, where they join as today.
- New error codes:
  - `REGISTRATION_CLOSED` (`403`)
  - `REGISTRATION_INVITE_REQUIRED` (`403`)
  - `EMAIL_DOMAIN_NOT_ALLOWED` (`422`)
  - `PROJECT_CREATION_RESTRICTED` (`403`)
  - `JOIN_LINK_DURATION_NOT_ALLOWED` (`422`)

  An invalid join token at registration uses the existing `JOIN_TOKEN_NOT_FOUND` and `JOIN_TOKEN_INACTIVE` codes.
- `GET /system/public` also returns `access` with `registration`, `projectCreation` and `maxJoinLinkDuration`. The domain list stays admin-only.
- Panel:
  - Hides sign-up where registration is not possible.
  - Explains the mode on the registration page.
  - Hides project creation from users who cannot create projects, including in the setup guide.
  - Offers only the allowed join link durations.
  - Gains an Access tab in the system settings.
- New text ships in English and Turkish.

**Database:** no schema change, migration or backfill. The `access` group is a row of the existing `system_settings` table under the key `access`, created only when an admin first saves it. `JoinToken.expiresAt` is not rewritten when the limit changes. The delta specs MUST state this.

Out of scope:

- Limiting which users a person can find in people search or start a chat with (people visibility). It was part of issue #34 and has been dropped from this change.
- Hiding email addresses in people search (email visibility). It was also part of issue #34 and has been dropped.
- Limiting which join links allow registration to links created by platform admins. In `invitation` mode any project admin can invite a new user, and the docs will say so.
- An admin action that creates or invites a user, email verification, a limit on how often a join link can be used, a password policy setting, and rate limiting of sign-in and registration.

## Capabilities

### New Capabilities

- `account-registration`: who can create an account, how the registration mode, join token and email domain list are checked, and how the panel offers sign-up.

### Modified Capabilities

- `system-settings`: the closed group set gains `access`, with its fields, defaults and validation.
- `public-settings`: the public response gains `access`.
- `project-membership`: project creation follows `projectCreation`, and the panel hides creation from users who cannot create projects.
- `project-join-link`: link creation follows `maxJoinLinkDuration`, the effective expiry applies to existing links, the invite dialog offers only allowed durations, and the join screen offers sign-up only when it is possible.
- `panel-system-settings`: a new Access tab.
- `panel-directory-shell`: the setup guide does not offer a project form to users who cannot create projects.

## Impact

- `packages/contracts`: the `access` settings group, the `joinToken` field of the register body, the public settings schema, the five error codes and a shared duration ordering helper.
- `apps/api`:
  - the register flow in `auth.service.ts`;
  - project creation and join token creation, listing, preview, revoke and accept in `projects.service.ts` and `join-token.ts`;
  - the public settings service.
  - Bruno requests for registration, projects and join tokens.
- `apps/panel`:
  - the login, registration and join screens;
  - the project list, `/projects/new` and the setup guide;
  - the invite dialog and the system settings page;
  - the `en`/`tr` locales.
- No new dependency, environment variable or Docker change.
- A changeset, `abinest/docs` updates (access settings, registration and join links) and an update of issue #34 that moves people visibility and email visibility out of scope.
