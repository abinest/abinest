# Spec Delta

## MODIFIED Requirements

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

## ADDED Requirements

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
For an entry with a registry listing, the page MUST show the screenshots, with a way to view each at full size, and the changelog. For an entry with `registry` not null, it MUST show the version history with each version's publish date, marking prereleases, incompatible releases and the installed version, the publish date of the newest stable release, and a link to the repository. A section without data MUST be left out.

#### Scenario: Newest stable release before installation
- **WHEN** an admin opens an available plugin whose listing has two screenshots and a changelog
- **THEN** the page shows both screenshots and the changelog

#### Scenario: Plugin without listing files
- **WHEN** a plugin has no listing files
- **THEN** the page shows its id, letter avatar, version history and Install action, with no screenshot or changelog section

#### Scenario: Local plugin
- **WHEN** an admin opens a local plugin that is not in the registry
- **THEN** the page shows its name, description, category and letter avatar and no registry sections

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
