# Spec Delta

## ADDED Requirements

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

## MODIFIED Requirements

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
