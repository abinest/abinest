# Proposal

## Why

The API can already list, install and enable/disable plugins, and the `plugin-lifecycle` change adds update and uninstall, but an admin can only reach any of it with an HTTP client. The panel has no screen for plugins at all (it only loads the UI entries of running ones). Admins need one place in the panel to browse the registry and install, update, disable and remove plugins.

## What Changes

- Add an admin-only **Plugins** page at `/plugins`, reachable from the admin group of the account menu, listing every plugin from `GET /api/v1/plugins` (installed and registry) with its state.
- Each plugin shows what the admin can do with it: **Install** (registry plugin, compatible, not installed), **Update to vX** (registry-installed, newer `latestVersion`), **Enable / Disable**, **Uninstall**. Incompatible releases, local plugins and a failed start are shown as states, with the unavailable actions disabled and explained.
- **Uninstall** opens a confirmation dialog. By default the plugin's database is kept. An opt-in "also delete the plugin's database" option requires typing the plugin id before the destructive button is enabled. The plugin's bot user, its messages and its files always stay.
- Show whether the registry is reachable and let the admin refresh the list. An unreachable registry never hides installed plugins.
- Follow the panel's feedback rules: busy state on the acting control, translated error code in the page flow, short-lived success acknowledgement. Add the missing `errors.PLUGIN_*` messages (existing and new codes) in English and Turkish.
- After install, update or uninstall the panel refreshes its plugin list. Plugin panel entries are still loaded once per page load, so after Install or Update the page shows a hint that a reload is needed for a plugin's UI to appear or change.

## Capabilities

### New Capabilities

- `plugin-marketplace`: the admin plugin management page of the panel: access, listing, per-plugin states and actions, uninstall confirmation, feedback, and localization.

### Modified Capabilities

None.

## Impact

- **Panel only** (`apps/panel`): new route, view, API module, query keys, pure state helper with tests, nav entry in `UserMenu.vue`, new strings in `locales/en.ts` and `locales/tr.ts`.
- **Depends on** the `plugin-lifecycle` change for update, uninstall, `install.source` and the new error codes (`PLUGIN_NOT_MANAGED`, `PLUGIN_BUSY`, `PLUGIN_UP_TO_DATE`, `PLUGIN_UPDATE_FAILED`); `@abinest/contracts` must contain them before this change is built. List, install and enable/disable work against the API as it is today.
- **No database or API change** in this change.
- **Docs (`abinest/docs`):** the panel/admin guide needs a section on the Plugins page; named in the last task.
- **Not in scope:** choosing a version or downgrading, showing release notes or plugin descriptions (the registry list has none), live reload of plugin UI after install without a page reload, showing whether a plugin holds data, and bulk actions.
