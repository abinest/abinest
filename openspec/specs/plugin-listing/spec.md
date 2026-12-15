# plugin-listing Specification

## Purpose

Defines the listing information that describes a plugin to an admin, and how the host resolves it for installed and registry plugins.

## Requirements

### Requirement: Plugin categories
The fixed category list MUST be `communication`, `meetings`, `project-management`, `time-tracking`, `productivity`, `knowledge`, `developer-tools`, `devops`, `hr`, `finance`, `customer-support`, `culture` and `other`. The host MUST accept any well-formed category, so that a later category does not make a plugin incompatible with an older host. A category outside the list MUST be presented as `other`.

#### Scenario: Later category is accepted
- **WHEN** a manifest declares `category` `security`, which the host does not know
- **THEN** the manifest is accepted and the plugin is presented in the Other category

#### Scenario: Malformed category is rejected
- **WHEN** a manifest declares `category` `Developer Tools`
- **THEN** the host rejects the manifest

### Requirement: List items carry listing information
Every plugin list item, including the item returned by install, update and enable or disable, MUST carry `listing` with `name`, `description` and `category`. Each of those fields MUST be a string, or null when no source provides it. A missing field MUST NOT change whether the plugin can be installed, updated or started.

#### Scenario: Plugin without listing information
- **WHEN** neither the registry releases nor the installed manifest of `hello-plugin` declare `name`, `description` or `category`
- **THEN** its item has `listing` with all three fields null and its release can still be installed

### Requirement: Registry plugins take listing information from the newest stable release
For a plugin that is not installed, or is installed with `source` `REGISTRY`, each listing field MUST come from the manifest of the newest non-prerelease release by semver, whether or not that release is compatible with the host. The host MUST read each field independently of the rest of the manifest, so that an unknown or invalid field elsewhere does not hide it.

#### Scenario: Shown before installation
- **WHEN** the newest stable release of `hello-plugin` declares `name` `Hello` and it is not installed
- **THEN** its item has `listing.name` `Hello` and `install` null

#### Scenario: Newer release the host cannot parse
- **WHEN** the newest stable release has `name` `Hello` and a manifest field the host does not know
- **THEN** the release is `compatible` false and `listing.name` is still `Hello`

#### Scenario: Prerelease is ignored
- **WHEN** releases `0.3.0` (prerelease, `name` `Next`) and `0.2.0` (`name` `Hello`) exist
- **THEN** `listing.name` is `Hello`

#### Scenario: Invalid value is dropped
- **WHEN** the newest stable release declares `description` as a number and `name` `Hello`
- **THEN** `listing.description` is null and `listing.name` is `Hello`

### Requirement: Installed manifest supplies listing information
For a plugin installed with `source` `LOCAL`, the listing fields MUST come only from the installed `plugin.json`. For a plugin installed with `source` `REGISTRY`, a field the registry does not provide MUST come from the installed `plugin.json`.

#### Scenario: Local plugin
- **WHEN** a local plugin's manifest declares `name` `Local tool` and the registry has the same id with `name` `Other`
- **THEN** `listing.name` is `Local tool`

#### Scenario: Registry unreachable
- **WHEN** no index can be read and a registry-installed plugin's manifest declares `name` `Hello`
- **THEN** `listing.name` is `Hello`

### Requirement: Registry index lists listing files
A plugin entry of the registry index MAY carry `listing` as `{ version, icon?, screenshots?, changelog? }`, where `version` is the release the files were taken from, `icon` and `changelog` are paths and `screenshots` is an ordered array of at most 8 paths. The host MUST read paths as relative to the registry repository root, with `formatVersion` still `1`.

#### Scenario: Entry with listing files
- **WHEN** `hello-plugin` has `listing` `{ "version": "0.2.0", "icon": "listing/hello-plugin/icon.png", "screenshots": ["listing/hello-plugin/screenshots/01.png"], "changelog": "listing/hello-plugin/CHANGELOG.md" }`
- **THEN** the host offers its icon, one screenshot and its changelog

#### Scenario: Partial listing
- **WHEN** `listing` has only `version` and `changelog`
- **THEN** the host offers the changelog and no images

### Requirement: Listing data from the index is untrusted
A listing path MUST begin with `listing/<pluginId>/` and MUST NOT contain an empty, `.` or `..` segment or a backslash. The host MUST ignore a path that breaks these rules, and a `listing` that does not have the defined shape, without rejecting the index or the plugin's releases.

#### Scenario: Path outside the plugin folder
- **WHEN** `hello-plugin` lists `icon` `listing/hello-plugin/../../secrets.png`
- **THEN** its item has no icon and nothing is requested for that path

#### Scenario: Malformed listing
- **WHEN** `listing` is a string
- **THEN** the plugin is listed and installable, with no listing files

### Requirement: List items carry listing file URLs
The `listing` of every plugin list item MUST also have `iconUrl` as a string or null, `screenshotUrls` as an array in file order, and `changelogUrl` as a string or null. The URLs MUST be same-origin API paths. For a registry plugin they MUST change when the listing `version` changes. A plugin installed with `source` `LOCAL` MUST have URLs only for the files its own folder has and MUST NOT take any from the registry. A plugin that is not `LOCAL` and has no index entry MUST have no URLs.

#### Scenario: Registry plugin before installation
- **WHEN** the index lists an icon and two screenshots for `poll-plugin`, which is not installed
- **THEN** its item has a non-null `iconUrl` and two `screenshotUrls`

#### Scenario: Local plugin
- **WHEN** a local plugin has the same id as a registry plugin with listing files, and its own folder has none
- **THEN** `iconUrl` and `changelogUrl` are null and `screenshotUrls` is empty

#### Scenario: Local plugin with files
- **WHEN** a local plugin's folder holds `icon.png`
- **THEN** its `iconUrl` is non-null, whatever the registry lists for that id

### Requirement: API serves listing files to admins
The API MUST serve a listed file at `GET /api/v1/plugins/:pluginId/listing/icon`, `/listing/screenshots/:position`, counted from 0, and `/listing/changelog`, reading it from the registry repository, or from its own folder for a plugin installed with `source` `LOCAL`. An unlisted or missing file MUST respond `404` and `NOT_FOUND`, and an unreadable index `503` and `PLUGIN_REGISTRY_UNAVAILABLE`, except for a local plugin. A `USER` MUST receive `403`, and a missing session `401`.

#### Scenario: Private registry
- **WHEN** the registry repository is private, a token is set and an admin requests a listed icon
- **THEN** the response is `200` with the image, and the token appears in no response or log

#### Scenario: Position out of range
- **WHEN** a plugin has one screenshot and an admin requests position `1`
- **THEN** the response is `404` and `NOT_FOUND`

#### Scenario: User forbidden
- **WHEN** a `USER` requests a listed icon
- **THEN** the response is `403` and `AUTH_INSUFFICIENT_ROLE`

#### Scenario: Local plugin while the registry is down
- **WHEN** no index can be read and an admin requests the icon of a local plugin whose folder has `icon.png`
- **THEN** the response is `200` with the image

#### Scenario: Local plugin without the file
- **WHEN** an admin requests the icon of a local plugin whose folder has no `icon.png`
- **THEN** the response is `404` and `NOT_FOUND`, and the registry is not asked

#### Scenario: Id that is not an installed plugin
- **WHEN** an admin requests `/api/v1/plugins/..%2Fsecrets/listing/icon`, or the icon of an id with no install row
- **THEN** no file outside a plugin folder is read and the response is `404` and `NOT_FOUND`

### Requirement: Served listing files are checked
An icon or screenshot MUST be served only when its content is PNG or WebP and at most 256 KiB or 2 MiB respectively, and a changelog only when at most 256 KiB. A file that fails a check or cannot be read, local ones included, MUST respond `502` and `PLUGIN_DOWNLOAD_FAILED`. Responses MUST set `X-Content-Type-Options: nosniff` and private caching, an image with its detected type and a changelog as `text/plain`. A local file MUST be revalidated by the browser on every use.

#### Scenario: SVG listed as an image
- **WHEN** the listed icon holds SVG text
- **THEN** the response is `502` and `PLUGIN_DOWNLOAD_FAILED` and the content is not sent

#### Scenario: Oversized changelog
- **WHEN** the listed changelog is larger than 256 KiB
- **THEN** the response is `502` and `PLUGIN_DOWNLOAD_FAILED`

#### Scenario: Changelog is not rendered by the browser
- **WHEN** an admin opens the changelog URL directly
- **THEN** the content is shown as plain text and no script runs

#### Scenario: Local icon is replaced
- **WHEN** the author overwrites `icon.png` in a local plugin's folder and the admin reloads the plugins page
- **THEN** the new icon is shown without waiting for a cached copy to expire

#### Scenario: Local icon is not an image
- **WHEN** a local plugin's `icon.png` holds SVG text
- **THEN** the response is `502` and `PLUGIN_DOWNLOAD_FAILED` and the content is not sent

### Requirement: Local plugins take listing files from their folder
For a plugin installed with `source` `LOCAL`, the host MUST look in the plugin's folder under the plugins directory for `icon.png`, `CHANGELOG.md` and a `screenshots/` folder. Screenshots are the `.png` and `.webp` files of `screenshots/` whose name does not start with a dot, the first 8 in name order. A symbolic link, a directory or a missing file MUST count as absent, and no other path MUST be read.

#### Scenario: Folder with listing files
- **WHEN** the folder of local plugin `hello-plugin` holds `icon.png`, `CHANGELOG.md` and `screenshots/01.png` and `screenshots/02.webp`
- **THEN** its item has an `iconUrl`, a `changelogUrl` and two `screenshotUrls`

#### Scenario: Screenshots are taken in name order and capped
- **WHEN** `screenshots/` holds ten `.png` files
- **THEN** the item has eight `screenshotUrls`, and position `0` serves the file that sorts first

#### Scenario: Other files are ignored
- **WHEN** `screenshots/` holds `.hidden.png`, `notes.txt` and `01.png`
- **THEN** the item has one screenshot URL, for `01.png`

#### Scenario: Linked file is ignored
- **WHEN** `icon.png` in the plugin folder is a symbolic link
- **THEN** the item has no `iconUrl`

#### Scenario: Folder without listing files
- **WHEN** the plugin folder has none of the three
- **THEN** the item has no URLs and the plugin keeps its name, description and category from `plugin.json`

#### Scenario: Plugins directory is a link to a checkout
- **WHEN** `PLUGINS_DIR/hello-plugin` is a symbolic link to a plugin repository that holds `icon.png`
- **THEN** the item has an `iconUrl`
