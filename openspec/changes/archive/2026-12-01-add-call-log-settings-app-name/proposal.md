# Proposal

## Why

Admins can rename the application and run the instance from the panel, but the new name appears only in emails, voice calls cannot be turned off without removing the LiveKit environment variables, and the log level can only change with a restart (issue #32).

## What Changes

- A new endpoint, `GET /system/public`, is readable without a session and returns only public settings: the application name and whether calls are enabled.
- `GET /calls/config` is removed. Voice calls are not in a release yet, so no released API loses an endpoint. The panel reads `callsEnabled` from the public settings, so anyone, signed in or not, can see whether calls are enabled.
- The panel shows the configured application name on the sign-in, registration and join pages, in the directory masthead and in the browser tab. Text about the software itself, such as the update notice, keeps saying "abinest".
- A new `calls` settings group with `enabled` (default `true`) turns voice calls on or off. New calls need both a complete LiveKit configuration and this setting.
- Turning calls off blocks only new calls. A call that is already ringing can still be accepted or declined, and a live call keeps working, including signaling reconnects, webhooks and sweeps.
- The admin settings response reports whether LiveKit is configured. Without it, the panel disables the calls switch and says why.
- A new `diagnostics` settings group with `logLevel` (default `null`) overrides `LOG_LEVEL` while the API runs. `null` restores the environment behaviour. `silent` is not selectable.
- The API logger is built around one shared Pino instance. Today `nestjs-pino` creates two independent ones, so a runtime level change would miss the logs written outside HTTP requests.
- The General settings tab gains a voice calls section and a diagnostics section. New text ships in English and Turkish.

**Database:** no schema change, migration or backfill. The two new groups are stored as rows of the existing `system_settings` table under the new keys `calls` and `diagnostics`, created only when an admin first saves them. The delta specs MUST state this.

Out of scope: propagating settings changes between several API replicas. The settings snapshot is per process today, for every group.

## Capabilities

### New Capabilities

- `public-settings`: the public settings endpoint and the places where the panel shows the configured application name.
- `api-log-level`: how the API's effective log level follows the environment and the runtime setting.

### Modified Capabilities

- `system-settings`: the closed group set gains `calls` and `diagnostics`, and the admin response's runtime block reports whether calls are configured.
- `panel-system-settings`: the General tab holds the two new groups and their controls.
- `voice-calls`: "configured" (LiveKit environment) and "enabled" (configured and switched on) become separate conditions, and each call behaviour is tied to one of them.

## Impact

- `packages/contracts`: system settings schemas and a public settings schema, without the call config schema.
- `apps/api`: logger module, calls service, call sweeper, call webhook, signaling proxy, app config, system settings service and a new public controller. Bruno requests.
- `apps/panel`: layouts, directory masthead, document title, General settings tab, public settings query and `en`/`tr` locales.
- No new dependencies, environment variables or Docker changes. Upgrading without changing settings keeps calls and logging as before.
- A changeset, and `abinest/docs` updates for the `LOG_LEVEL` reference and the new panel settings.
