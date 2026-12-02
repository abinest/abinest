# Tasks

## 0. Branch

- [x] 0.1 Create git branch `feat/merge-security-settings` from the current HEAD; verify with `git branch --show-current`

## 1. Contracts and API

- [x] 1.1 Replace the `auth` and `passwordPolicy` entries of the settings registry with `security` (same defaults, ranges and idle-versus-lifetime refine) and update the contracts tests; verify with `pnpm exec turbo run lint typecheck test build --filter=@abinest/contracts`
- [x] 1.2 Move the API readers and the mail requirement to `security`, add the single mapping to the unprefixed complexity shape, update the API tests and fakes (including that old rows are ignored) and the `bruno/system` requests; verify with `pnpm exec turbo run lint typecheck test --filter=@abinest/api`

## 2. Panel

- [x] 2.1 Point the three sections at `security`, rename the tab, its URL, component and `en`/`tr` tab text to Security, invalidate public settings on a `security` save, and update the panel tests (each section sends only its changed fields); verify with `pnpm exec turbo run lint typecheck test --filter=@abinest/panel`

## 3. Release notes, docs and integration

- [x] 3.1 Add a changeset in `.changeset/` saying the groups are replaced and that values stored under `auth` and `passwordPolicy` are reset, and fix the old group and tab names in the unreleased changesets; verify no `.changeset/*.md` presents an old name as current
- [x] 3.2 Confirm no `abinest/docs` page names the old groups or the Authentication tab, updating any that does; verify with a search of the docs repo
- [x] 3.3 Run `pnpm typecheck`, `pnpm test`, `pnpm build` and `pnpm exec turbo run lint`; verify all pass

## 4. Pull request

- [x] 4.1 Commit the remaining work, push the branch, and open a pull request against `main`
