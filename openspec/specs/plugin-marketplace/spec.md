# plugin-marketplace Specification

## Purpose

Lets a platform admin browse the plugin registry and manage plugins from the panel: install, update to the latest release, enable or disable, and uninstall with or without deleting the plugin's database.

## Requirements

### Requirement: Plugins page is admin-only
The panel MUST serve the plugins page at the route `/plugins`, named `plugins`, with `requiresRole` `ADMIN`. A signed-in `USER` who opens it MUST be handled by the existing role guard, and a signed-out visitor by the existing sign-in guard. The admin group of the account menu MUST contain a Plugins destination that opens this route and is shown only to an `ADMIN`. The destination MUST show as selected while the plugins route is open.

#### Scenario: Admin opens the page from the menu
- **WHEN** a signed-in `ADMIN` opens the account menu and selects Plugins
- **THEN** the panel shows the plugins page

#### Scenario: Plugins destination hidden from users
- **WHEN** a signed-in `USER` opens the account menu
- **THEN** the menu has no Plugins destination

#### Scenario: Direct visit by a user
- **WHEN** a signed-in `USER` opens `/plugins` directly
- **THEN** the panel does not show the plugins page, as for any other admin-only route

### Requirement: Page lists installed and registry plugins
The page MUST load `GET /api/v1/plugins` and parse it with the shared `pluginListSchema`. It MUST show one entry per item, in the response order, with the plugin id, the installed version when `install.version` is not null, the `registry.latestVersion` when it is not null, and the state of the plugin. While the read is pending it MUST show the in-page pending text; a failed read MUST show the translated error in the page flow and no entries. An empty list MUST show an empty message. The page MUST offer a control that re-reads the list.

#### Scenario: Entries from the API
- **WHEN** the API returns `hello` (installed, `0.0.1`) and `hello-plugin` (registry only, latest `0.1.0`)
- **THEN** the page shows both ids, `0.0.1` for the first and `0.1.0` as the available version of the second

#### Scenario: Empty list
- **WHEN** the API returns `data` as an empty array
- **THEN** the page shows the empty message

#### Scenario: Refresh
- **WHEN** the admin activates the refresh control
- **THEN** the panel requests the list again

### Requirement: Page can filter by installation
The page MUST offer the filters All, Installed and Available, defaulting to All. Installed MUST show entries whose `install` is not null; Available MUST show entries whose `install` is null and whose `registry` is not null. The page MUST also offer a text search that keeps entries whose id, `listing.name` or `listing.description` contains the typed text, ignoring case, combined with the active filter. Filtering MUST happen in the panel without a request.

#### Scenario: Installed filter
- **WHEN** the admin selects Installed
- **THEN** only entries with an installed copy are shown

#### Scenario: Search combines with the filter
- **WHEN** the admin selects Available and types `hel`
- **THEN** only not-installed registry entries whose id, name or description contains `hel` are shown

#### Scenario: Search by description
- **WHEN** the admin types `vote` and an entry's description contains `Vote`
- **THEN** that entry is shown even though its id does not contain `vote`

### Requirement: Plugin state and available actions
Each entry MUST derive one primary state and its actions from `install` and `registry`, in this priority order, and the derivation MUST be a pure function covered by tests:

1. `install` null and `registry` null: not shown (cannot occur from the API; ignored).
2. `install` null and `registry.latestVersion` null: state Incompatible; no action; the page MUST explain that no release fits this host.
3. `install` null: state Available; action Install.
4. `install.present` false: state Missing, whatever `install.source` and `install.enabled` are; Uninstall, and Install when the registry is available and `registry.latestVersion` is not null; no Enable, Disable or Update; the page MUST explain that the plugin's folder is no longer in the plugins directory and that it can be removed from the list or installed again.
5. `install.source` `LOCAL`: state Local; Enable or Disable by `install.enabled`; no Update and no Uninstall; the page MUST explain that the plugin was not installed from the registry.
6. `install.enabled` true and `install.running` false: state Failed to start; Disable, Update (when one is available) and Uninstall.
7. `install.enabled` false: state Disabled; Enable, Update (when one is available) and Uninstall.
8. Otherwise: state Running; Disable, Update (when one is available) and Uninstall.

An Update is available when `registry.latestVersion` is not null, `install.version` is not null, and `latestVersion` is greater than `install.version` by comparing major, minor and patch as numbers. When both versions are equal, or `install.version` is greater, no Update is offered. Update MUST be labelled with the target version.

#### Scenario: Not installed and compatible
- **WHEN** an entry has `install` null and `registry.latestVersion` `0.1.0`
- **THEN** it is Available with an Install action

#### Scenario: No compatible release
- **WHEN** an entry has `install` null and `registry.latestVersion` null
- **THEN** it is Incompatible and offers no action

#### Scenario: Update available
- **WHEN** a registry-sourced entry is installed at `0.1.0` and `latestVersion` is `0.2.0`
- **THEN** it offers Update to `0.2.0`

#### Scenario: Installed is newer or equal
- **WHEN** a registry-sourced entry is installed at `0.3.0` and `latestVersion` is `0.2.0`
- **THEN** it offers no Update

#### Scenario: Version compare is numeric
- **WHEN** installed is `0.9.0` and `latestVersion` is `0.10.0`
- **THEN** it offers Update to `0.10.0`

#### Scenario: Local plugin
- **WHEN** an entry has `install.source` `LOCAL` and `install.present` true
- **THEN** it offers only Enable or Disable and no Update or Uninstall

#### Scenario: Failed start
- **WHEN** an entry has `install.enabled` true, `install.running` false and `install.present` true
- **THEN** it is shown as Failed to start with Disable and Uninstall available

#### Scenario: Local plugin whose folder is missing
- **WHEN** an entry has `install.source` `LOCAL`, `install.present` false and `registry` null
- **THEN** it is Missing with only Uninstall available and the missing-folder explanation is shown

#### Scenario: Missing plugin that the registry offers
- **WHEN** an entry has `install.present` false, the registry is available and `registry.latestVersion` is `0.1.0`
- **THEN** it is Missing with Uninstall and Install available and no Update, Enable or Disable

#### Scenario: Registry install whose folder is gone
- **WHEN** an entry has `install.source` `REGISTRY`, `install.enabled` true, `install.running` false and `install.present` false
- **THEN** it is Missing, not Failed to start

#### Scenario: Missing plugin while the registry is unreachable
- **WHEN** an entry has `install.present` false and the list response has `registry.available` false
- **THEN** it is Missing with only Uninstall available

### Requirement: Registry availability is shown
When the list response has `registry.available` false, the page MUST show a notice in the page flow that the registry cannot be reached, MUST keep showing installed plugins, and MUST NOT offer Install, since Install needs the registry. Update MUST NOT be offered either, because no `latestVersion` is known.

#### Scenario: Registry unreachable
- **WHEN** the response has `registry.available` false and `hello` is installed
- **THEN** the notice is shown, `hello` is listed with Disable available, and no Install or Update action is offered

### Requirement: Actions call the plugin API and refresh the list
The page MUST call `POST /api/v1/plugins` with `{ pluginId }` for Install, `POST /api/v1/plugins/:pluginId/update` for Update, `PATCH /api/v1/plugins/:pluginId` with `{ enabled }` for Enable and Disable, and `DELETE /api/v1/plugins/:pluginId` for Uninstall (with `?purgeData=true` only for permanent data removal). Install MUST NOT send a `version`. Responses MUST be checked against the shared contracts where a body exists. After a write succeeds the panel MUST re-read the plugin list. The panel MUST NOT load or unload plugin panel entries as part of these writes. While one plugin has a write in flight, all actions of that plugin MUST be disabled and the acting control MUST show its busy state; other plugins stay usable.

#### Scenario: Install latest
- **WHEN** the admin activates Install on `hello-plugin`
- **THEN** the panel sends `POST /api/v1/plugins` with body `{ "pluginId": "hello-plugin" }` and no `version`

#### Scenario: Busy state is per plugin
- **WHEN** an Update of `hello-plugin` is in flight
- **THEN** that entry's actions are disabled and the Update control is busy, and another entry's actions remain enabled

#### Scenario: List refreshes after a write
- **WHEN** an Uninstall succeeds
- **THEN** the panel re-reads `GET /api/v1/plugins` and does not request `GET /api/v1/plugins/ui`

### Requirement: Uninstall asks for confirmation and offers database removal
Uninstall MUST open a confirmation dialog that names the plugin and states that the plugin will stop and its files will be removed. The dialog MUST state that the plugin's bot user, its messages and its files are kept. It MUST offer an unchecked option to also delete the plugin's database, and when it is checked the dialog MUST explain that the plugin's database is removed and that this cannot be undone. When the option is checked, the confirm control MUST stay disabled until the typed text equals the plugin id exactly. With the option unchecked, the dialog MUST say the plugin's database is kept. Cancel MUST close the dialog and send nothing. Confirming MUST send the Uninstall request with `purgeData=true` only when the option is checked.

#### Scenario: Default keeps the database
- **WHEN** the admin opens the Uninstall dialog and confirms without ticking the option
- **THEN** the panel sends `DELETE /api/v1/plugins/:pluginId` without `purgeData`

#### Scenario: Database removal needs the plugin id
- **WHEN** the admin ticks the option and has typed a different text
- **THEN** the confirm control is disabled

#### Scenario: Typed id enables database removal
- **WHEN** the admin ticks the option and types the exact plugin id
- **THEN** the confirm control is enabled and confirming sends `DELETE /api/v1/plugins/:pluginId?purgeData=true`

#### Scenario: Cancel sends nothing
- **WHEN** the admin cancels the dialog
- **THEN** no request is sent and the plugin is unchanged

### Requirement: Feedback follows the panel rules
A failed plugin write MUST show the translated message for the problem `code` in the page flow of the affected entry, MUST NOT show a floating error, and MUST be cleared by a later successful write to that entry. A successful Install, Update, Enable, Disable or Uninstall MUST show a short-lived acknowledgement that names the action. After a successful Install or Update the page MUST show a persistent hint in the page flow that a page reload is needed for a plugin's panel UI to load or change, until the page is reloaded. Installing a plugin whose response has `install.running` false MUST show the Failed to start state, not a success-only message.

#### Scenario: Update failure stays on the entry
- **WHEN** an Update fails with `PLUGIN_UPDATE_FAILED`
- **THEN** the entry shows the translated message in its own content flow and no floating error appears

#### Scenario: Busy error
- **WHEN** a write fails with `PLUGIN_BUSY`
- **THEN** the entry shows the translated busy message and the actions are usable again

#### Scenario: Success acknowledgement
- **WHEN** Disable succeeds
- **THEN** a short-lived acknowledgement names the disable action

#### Scenario: Reload hint
- **WHEN** an Install succeeds
- **THEN** the page shows the reload hint until the page is reloaded

### Requirement: Plugin texts are localized
Every visible string of the page, including state names, action labels, dialog text, notices and the translated message of every `PLUGIN_*` error code in the shared `ErrorCode` list (`PLUGIN_NOT_FOUND`, `PLUGIN_TIMEOUT`, `PLUGIN_NOT_IN_REGISTRY`, `PLUGIN_ALREADY_INSTALLED`, `PLUGIN_INCOMPATIBLE`, `PLUGIN_DOWNLOAD_FAILED`, `PLUGIN_ARCHIVE_INVALID`, `PLUGIN_REGISTRY_UNAVAILABLE`, and, once present in the contracts, `PLUGIN_NOT_MANAGED`, `PLUGIN_BUSY`, `PLUGIN_UP_TO_DATE`, `PLUGIN_UPDATE_FAILED`), MUST exist in the English and the Turkish locale with the same keys. No raw server detail string MUST be shown.

#### Scenario: Turkish locale
- **WHEN** the active locale is Turkish and an Install fails with `PLUGIN_DOWNLOAD_FAILED`
- **THEN** the entry shows the Turkish message for that code

#### Scenario: Locale parity
- **WHEN** the locale resources are compared
- **THEN** every plugins key and every `errors.PLUGIN_*` key present in one locale is present in the other

### Requirement: Entries show listing information
Each entry MUST show `listing.name` as its title, or the plugin id when the name is null, and MUST keep the plugin id visible. It MUST show `listing.description` and the category label when present. It MUST show the icon when `listing.iconUrl` is set, and a letter avatar taken from the title when it is null or the image cannot be loaded. The title MUST open the plugin's detail page.

#### Scenario: Registry plugin before installation
- **WHEN** an available entry has name `Polls`, description `Vote in rooms` and category `communication`
- **THEN** the entry shows the avatar letter `P`, `Polls`, `poll-plugin`, the description and the Communication label

#### Scenario: Entry without listing information
- **WHEN** all listing fields of `hello-plugin` are null
- **THEN** the entry shows `hello-plugin` as its title with the letter `H`, no description or category label, and its Install action

#### Scenario: Entry with an icon
- **WHEN** an entry has a `listing.iconUrl` that loads
- **THEN** the entry shows the icon instead of the letter

#### Scenario: Icon fails to load
- **WHEN** the icon request answers `502`
- **THEN** the entry shows the letter avatar and its actions stay usable

### Requirement: Page can filter by category
The page MUST offer a category filter that combines with the installation filter and the search. Its choices MUST be All categories, which is the default, and only those categories that at least one listed plugin belongs to, in the order of the fixed list. When the selected category has no plugin after the list is re-read, the filter MUST return to All categories.

#### Scenario: Only used categories are offered
- **WHEN** the listed plugins are in `communication` and `other` only
- **THEN** the filter offers All categories, Communication and Other

#### Scenario: Unknown category
- **WHEN** an entry has `listing.category` `security`
- **THEN** it is labelled Other and the Other filter shows it

#### Scenario: Entry without a category
- **WHEN** the admin selects Communication and an entry has `listing.category` null
- **THEN** that entry is hidden

#### Scenario: No categories at all
- **WHEN** no listed plugin has a category
- **THEN** the page shows no category filter

### Requirement: Category labels follow the locale
Every category of the fixed list MUST have a label in the English and the Turkish locale, and the page MUST show the label of the active locale.

#### Scenario: Turkish locale
- **WHEN** the active locale is Turkish and an entry is in `communication`
- **THEN** the entry shows the Turkish label for Communication

### Requirement: Plugin detail page
The panel MUST serve a plugin detail page at `/plugins/:pluginId` with `requiresRole` `ADMIN`, and the Plugins destination MUST show as selected on it. It MUST show the entry's icon or letter avatar, title, id, description, category and state, and offer a way back to the list. An id that is not in the plugin list MUST show a not-found message.

#### Scenario: Opened from the list
- **WHEN** an admin activates the title of `poll-plugin`
- **THEN** the panel shows `/plugins/poll-plugin` with the Plugins destination selected

#### Scenario: Direct visit by a user
- **WHEN** a signed-in `USER` opens `/plugins/poll-plugin`
- **THEN** the page is not shown, as for any other admin-only route

#### Scenario: Unknown id
- **WHEN** an admin opens `/plugins/nope`
- **THEN** the page shows the not-found message and the way back to the list

### Requirement: Detail page shows release information
When the entry's listing has screenshot URLs or a changelog URL, the page MUST show the screenshots, with a way to view each at full size, and the changelog. For an entry with `registry` not null, it MUST show the version history with each version's publish date, marking prereleases, incompatible releases and the installed version, the publish date of the newest stable release, and a link to the repository. A section without data MUST be left out.

#### Scenario: Newest stable release before installation
- **WHEN** an admin opens an available plugin whose listing has two screenshots and a changelog
- **THEN** the page shows both screenshots and the changelog

#### Scenario: Plugin without listing files
- **WHEN** a plugin has no listing files
- **THEN** the page shows its id, letter avatar, version history and Install action, with no screenshot or changelog section

#### Scenario: Local plugin
- **WHEN** an admin opens a local plugin that is not in the registry and whose folder has no listing files
- **THEN** the page shows its name, description, category and letter avatar and no registry sections

#### Scenario: Local plugin with listing files
- **WHEN** an admin opens a local plugin whose folder has an icon, two screenshots and a changelog
- **THEN** the page shows the icon, both screenshots and the changelog, and no registry sections

#### Scenario: Changelog fails to load
- **WHEN** the changelog request fails
- **THEN** a translated message is shown in the changelog section and the rest of the page stays usable

### Requirement: Changelog is rendered as safe Markdown
The changelog MUST be rendered as Markdown. Raw HTML MUST appear as text, images MUST NOT be loaded, and only `http`, `https` and `mailto` links MUST be followable, opening in a new tab.

#### Scenario: Raw HTML
- **WHEN** the changelog holds `<img src=x onerror=alert(1)>`
- **THEN** that text is shown and no request or script results

#### Scenario: Markdown image
- **WHEN** the changelog holds `![chart](https://example.com/a.png)`
- **THEN** no request is made to `example.com`

### Requirement: Detail page offers the list's actions
The detail page MUST offer the actions of the entry's state with the same confirmation, busy state, error messages and acknowledgements as the list. The reload hint MUST stay visible on both pages until the page is reloaded.

#### Scenario: Install from the detail page
- **WHEN** an admin activates Install on the detail page of an available plugin
- **THEN** the plugin is installed and the page shows its new state and the reload hint

#### Scenario: Hint survives navigation
- **WHEN** an admin installs on the detail page and goes back to the list
- **THEN** the list shows the reload hint
