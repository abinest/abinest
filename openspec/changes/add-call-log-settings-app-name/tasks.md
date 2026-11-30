# Tasks

## 1. Branch

- [x] 1.1 Create git branch `feat/add-call-log-settings-app-name` from the current HEAD and verify `git branch --show-current` prints it

## 2. Call and diagnostics settings in the API

- [x] 2.1 Rename `AppConfigService.callsEnabled` to `callsConfigured` across the calls service, sweeper, webhook controller, signaling proxy, web edge and their tests, with no behaviour change (design: Rename `callsEnabled`). Verify `callsEnabled` no longer appears in `apps/api` except where it names the combined condition, and API tests and typecheck pass
- [x] 2.2 Add the `calls` and `diagnostics` groups and `runtime.callsConfigured` to the system settings contracts, and return `callsConfigured` from `SystemSettingsService.read`, with no Prisma schema or migration change (spec `system-settings`). Update contract tests, settings service and HTTP tests (defaults, `silent` rejected, `null` clears, write without LiveKit, runtime flag), affected panel test fixtures, and add Bruno requests for patching both groups. Verify tests and typecheck pass for contracts, API and panel
- [x] 2.3 Gate `getConfig` and `start` on "configured and `calls.enabled`", and keep `accept`, `decline`, `hangUp` and `listLive` on "configured" (spec `voice-calls`). Add tests for: start rejected with nothing written or emitted after the switch, restart of calls after switching on, accept (also with `endActive`), decline, hang-up, live list, webhook, ring timeout and media room sweep with the switch off, and signaling forwarded while off. Verify API tests pass

## 3. Runtime log level

- [x] 3.1 Build the API logger around one shared Pino instance passed as `pinoHttp.logger`, with no `createPinoOptions` key beside it, and add `LogLevelService` that applies `diagnostics.logLevel ?? LOG_LEVEL` at application bootstrap and on the `diagnostics` change event (spec `api-log-level`, design: Share one Pino instance). Add a test through the real logger module that captures output and covers a request line and an out-of-request line after raising the level, clearing it, a stored level at startup, override of `LOG_LEVEL=silent`, and redaction and trace id fields still present. Verify API tests pass

## 4. Public instance information

- [x] 4.1 Add the strict public instance information schema to contracts and a separate `@Public()` controller for `GET /system/public` that builds `{ appName }` explicitly (spec `instance-branding`). Add HTTP tests for a signed-out caller, an admin with stored secrets receiving only `appName`, and a rename reflected without restart, plus a Bruno request. Verify contracts and API tests pass

## 5. Panel

- [x] 5.1 Add the public info API client, query key and `useAppName()` with the `abinest.appName` storage fallback and focus refetch; use it in `AuthLayout`, `JoinLayout`, the directory masthead and `document.title`; remove `common.appName` from both locales; invalidate the query after `general` is saved. Add tests for the shown name, tab title, stored name while pending or failed, blocked storage and refresh after save. Verify panel tests, lint and typecheck pass
- [x] 5.2 Refresh the call configuration on window focus, after `calls` is saved and after a start fails with `CALLS_DISABLED`, and remove the outdated stale time and its comment. Extend the room call button tests to cover the stale control disappearing, and verify panel tests, lint and typecheck pass
- [x] 5.3 Add the voice calls and diagnostics sections to the General settings tab with `en` and `tr` text: the calls switch (disabled and off without LiveKit, with the explanation) and the log level selector with the server default option and no `silent` (spec `panel-system-settings`, design: Select value for the server default). Add tests for the disabled switch, both patches including `{ "logLevel": null }`, and that each section saves only its own group. Verify panel tests, lint and typecheck pass
- [x] 5.4 Return `callsEnabled` from `GET /system/public` as the public settings and remove `GET /calls/config` with its schema, service method, panel client and Bruno request (spec `public-settings`, design: One public settings endpoint). Keep the enabled condition in one place, make the panel read both values from one query, and update the contract, API and panel tests. Verify tests, lint, typecheck and build pass for contracts, API and panel

## 6. Docs, changeset and integration checks

- [x] 6.1 In `abinest/docs`, update `reference/environment-variables.md` (the panel setting overrides `LOG_LEVEL`) and `guide/concepts.md` (application name, turning voice calls off while `LIVEKIT_*` stays in the environment, runtime log level). When the docs repository cannot be edited, list these changes in the pull request description. Verify the edited pages or the list exist
- [x] 6.2 Add a changeset in `.changeset/` for the touched versioned packages, following the existing changeset files, describing the new public settings endpoint, the new settings groups and `runtime.callsConfigured`. Remove `GET /calls/config` from the pending `voice-calls.md` changeset, because it never shipped. Verify the file exists
- [x] 6.3 Run `pnpm lint`, `pnpm typecheck`, `pnpm test` and `pnpm build`, and verify all pass (for lint, use `pnpm exec turbo run lint`)

## 7. Pull request

- [ ] 7.1 Commit the remaining work, push the branch, and open a pull request against `main`
