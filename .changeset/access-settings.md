---
"@abinest/contracts": minor
"@abinest/api": minor
"@abinest/panel": minor
---

Admins can control who can sign up, who can create projects and how long join links work, under Settings > Access. Changes apply without a restart, and the defaults keep the previous behaviour. There is no database migration and no new environment variable.

- A new `access` settings group, which `PATCH /api/v1/system/settings/access` accepts:
  - `registration`: `open` (default), `invitation`, where a new account needs an active join link, or `closed`.
  - `allowedEmailDomains`: the email domains that can sign up. `null` (default) allows every domain. Email addresses are not verified.
  - `projectCreation`: `everyone` (default) or `admins`.
  - `maxJoinLinkDuration`: `unlimited` (default), `30d`, `7d`, `1d` or `1h`.
- With `invitation`, every project admin can create links that let new people sign up. With `closed`, existing users can still join projects through join links.
- `POST /api/v1/auth/register` accepts an optional `joinToken`, which is checked only with `invitation`. Signing up does not add the user to the project.
- The join link limit also applies to existing links. A link's effective expiry is the earlier of its own expiry and its creation time plus the limit. Join token responses return that date, and nothing stored changes, so relaxing the limit restores links that only the limit had expired.
- `GET /api/v1/system/public` adds `access` with `registration`, `projectCreation` and `maxJoinLinkDuration`. The domain list is not included.
- New error codes: `REGISTRATION_CLOSED`, `REGISTRATION_INVITE_REQUIRED`, `EMAIL_DOMAIN_NOT_ALLOWED`, `PROJECT_CREATION_RESTRICTED` and `JOIN_LINK_DURATION_NOT_ALLOWED`.
- The panel hides sign-up, project creation and join link durations that the settings do not allow.
