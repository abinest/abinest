# Tasks

## 1. Branch

- [x] 1.1 Create git branch `feat/add-access-settings` from the current HEAD; verify with `git branch --show-current`

## 2. Contracts

- [x] 2.1 Add the `access` settings group: `registration`, `allowedEmailDomains` with `allowedEmailDomainSchema` (1 to 100 unique lowercase domains), `projectCreation` and `maxJoinLinkDuration`. Add it to `systemSettingsSchema`. Verify contracts tests cover:
  - the defaults;
  - an unknown mode;
  - `[]`, `@acme.com`, `*.acme.com`, `ACME.com` and a duplicate;
  - a valid list.
- [x] 2.2 Add `JOIN_TOKEN_DURATION_MS`, `isJoinTokenDurationAllowed` and `allowedJoinTokenDurations`, with `unlimited` as the longest duration; verify contracts tests cover every limit, including `unlimited` and `1h`.
- [x] 2.3 Add the optional `joinToken` (1 to 256 characters) to `registerSchema`. Add `access` with `registration`, `projectCreation` and `maxJoinLinkDuration` to `publicSettingsSchema`. Verify contracts tests:
  - reject a public body without `access`;
  - reject a public body with `allowedEmailDomains`;
  - accept a register body with and without `joinToken`.
- [x] 2.4 Add the error codes and their panel messages in `en` and `tr`:
  - `REGISTRATION_CLOSED` (403)
  - `REGISTRATION_INVITE_REQUIRED` (403)
  - `EMAIL_DOMAIN_NOT_ALLOWED` (422)
  - `PROJECT_CREATION_RESTRICTED` (403)
  - `JOIN_LINK_DURATION_NOT_ALLOWED` (422)

  Verify a contracts test checks the statuses, and that lint, typecheck and tests pass through Turbo for contracts, API and panel.

## 3. API join link limit

- [x] 3.1 In `join-token.ts`:
  - build `expiresAtFor` on `JOIN_TOKEN_DURATION_MS`;
  - add `effectiveExpiresAt`;
  - make `joinTokenStatus` take the limit.

  Pass `access.maxJoinLinkDuration` to the list, create, revoke, preview and accept paths, and return the effective expiry from `toJoinToken`. Verify unit and HTTP tests cover the `project-join-link` scenarios:
  - an old unlimited token under `7d`, with status, the listed expiry, and preview and accept answering `JOIN_TOKEN_INACTIVE`;
  - a recent token;
  - a shorter stored expiry;
  - relaxing the limit restores the token;
  - a revoked token stays revoked;
  - revoking a token the limit expired gives `JOIN_TOKEN_INACTIVE`;
  - no `join_tokens` row changes when the limit changes.
- [x] 3.2 Reject a create whose duration is longer than `access.maxJoinLinkDuration` with `JOIN_LINK_DURATION_NOT_ALLOWED`, and update the Bruno join token requests. Verify HTTP tests cover `30d` and `unlimited` rejected under `7d`, `7d` accepted, and `unlimited` accepted by default.

## 4. API registration

- [x] 4.1 Inject `SystemSettingsService` into `AuthService` and add the registration checks in the design order before the email lookup:
  - registration mode;
  - join token in `invitation` mode, using `joinTokenStatus` with the limit;
  - email domain after the last `@`, ignoring case.

  Add the Bruno register requests with and without `joinToken`. Verify HTTP tests cover every `account-registration` API scenario, including:
  - `closed` with a token;
  - `invitation` with no, active, revoked, unknown and limit-expired tokens;
  - `open` ignoring a stale token;
  - listed, unlisted and subdomain emails, including with a join token;
  - `REGISTRATION_CLOSED` and `EMAIL_DOMAIN_NOT_ALLOWED` winning over an email in use;
  - no user or session created on rejection;
  - the token stays active with no membership or notification;
  - a change applies to the next request without a restart.
- [x] 4.2 Verify with tests that sign-in of an existing user from an unlisted domain and in `closed` mode still succeeds. Verify that installing a plugin with a persona user and the bootstrap admin seed still work while `allowedEmailDomains` excludes their addresses.

## 5. API project creation and public settings

- [x] 5.1 Pass the caller's platform role from `ProjectsController.create` to `ProjectsService.create`. Reject a non-admin with `PROJECT_CREATION_RESTRICTED` when `access.projectCreation` is `admins`. Verify HTTP tests cover:
  - a `USER` rejected with no project created;
  - an `ADMIN` allowed;
  - the default `everyone`;
  - existing project admins can still edit their project and create join links.
- [x] 5.2 Return the three `access` fields from `SystemPublicService.read`, picked by name, and update the Bruno public settings and `access` patch requests. Verify HTTP tests cover:
  - the fresh install body without a session;
  - an admin getting the same body;
  - `allowedEmailDomains` absent;
  - a changed mode on the next read.

## 6. Panel sign-up

- [x] 6.1 Expose `access` from `usePublicSettings`, using the defaults while it is unknown. Invalidate the public settings query after saving the `access` group. Verify panel tests cover:
  - a pending read;
  - a failed read;
  - the invalidation after an `access` save.
- [x] 6.2 Show sign-up on the sign-in page only when it can succeed, and hide it on the join screen when registration is `closed`. Add `joinTokenFromRedirect`. On the registration page:
  - send the token from the redirect;
  - without one in `invitation` or `closed`, show the translated explanation and no form;
  - show translated messages for the new error codes and keep the input.

  Add `en` and `tr` text. Verify panel tests cover:
  - each mode with and without a join redirect;
  - the join screen in `closed` mode;
  - the redirect parser;
  - the request carrying the token;
  - a rejected domain.

## 7. Panel project creation

- [x] 7.1 When `access.projectCreation` is `admins` and the user is not a platform `ADMIN`:
  - hide project creation in the project list;
  - replace `/projects/new` with the project list;
  - show the translated invitation hint instead of the project form in `SetupGuide.vue`.

  Show the translated `PROJECT_CREATION_RESTRICTED` message on a failed create. Verify panel tests cover:
  - a `USER` and an `ADMIN` in both modes, for the list, the create route and the guide;
  - the guide's existing steps unchanged.

## 8. Panel invite dialog

- [x] 8.1 Build the invite dialog options from `allowedJoinTokenDurations(access.maxJoinLinkDuration)`. Preselect `7d` when it is offered, otherwise the longest offered duration. Show `JOIN_LINK_DURATION_NOT_ALLOWED` in the dialog. Verify panel tests cover:
  - the default options with `7d` selected;
  - `1d` offering `1d` and `1h` with `1d` selected;
  - `1h`;
  - the error message.

## 9. Panel Access tab

- [x] 9.1 Make `ExtensionListEditor.vue` take its normalizer, schema, maximum and message keys as props, and keep the Files tab behaviour. Verify the existing Files tab tests pass unchanged.
- [ ] 9.2 Add `AccessSettingsTab.vue` after General with:
  - the registration mode, the domain list with its all-domains choice and the reused list editor (trim, lowercase, strip a leading `@`), project creation, and the join link limit;
  - the explanations from the `panel-system-settings` spec, in `en` and `tr`.

  Verify panel tests cover:
  - the fresh install defaults with Save disabled;
  - ` @ACME.com` normalized to `acme.com`;
  - a rejected entry;
  - a blocked empty list;
  - `{ "allowedEmailDomains": null }` sent for all domains;
  - the tab in the URL;
  - the invitation and domain explanations.

## 10. Integration checks

- [ ] 10.1 Run `pnpm exec turbo run lint`, `pnpm typecheck`, `pnpm test` and `pnpm build`, and confirm that all pass.

## 11. Docs, release notes and issue

- [ ] 11.1 Update `abinest/docs`:
  - `guide/concepts.md`: who can create projects, the join link duration limit and its effect on older links, and registering through a join link.
  - `guide/what-is-abinest.md`: invitations may be the only way in.
  - The page that documents the system settings (`self-hosting/system-settings.md`; create it if the docs do not have it yet): the Access tab, every setting and default. Also state:
    - in `invitation` mode every project admin can invite new users;
    - the domain list does not prove address ownership;
    - `closed` keeps join links for existing users;
    - the public settings now include `access`.
  - `self-hosting/first-admin.md`: the bootstrap admin is not affected by the access settings.
  - `self-hosting/upgrading.md`: defaults keep the previous behaviour.

  If the docs repository is not available, list these pages in the PR description. Verify the docs build passes.
- [ ] 11.2 Add a changeset in `.changeset/` for contracts, API and panel that names:
  - the `access` settings group;
  - the optional `joinToken` on registration;
  - the `access` field of the public settings;
  - the five new error codes;
  - the effective join link expiry.

  Verify `pnpm exec changeset status` lists it.
- [ ] 11.3 Update issue #34 with `gh issue edit 34`:
  - remove people visibility and email visibility from the problem statement, the proposal, the acceptance criteria and the technical notes, and list them under an "Out of scope" section;
  - replace the open question on existing join links with the decision that the limit also applies to them;
  - state the decided difference between invitation only and closed.

  Show the user the new text and wait for approval before editing. Verify with `gh issue view 34`.

## 12. Pull request

- [ ] 12.1 Commit the remaining work, push the branch, and open a pull request against `main`

## Workflow follow-up

- Archive the change after review.
