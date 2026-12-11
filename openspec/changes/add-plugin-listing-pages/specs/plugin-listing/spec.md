# Spec Delta

## ADDED Requirements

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
The `listing` of every plugin list item MUST also have `iconUrl` as a string or null, `screenshotUrls` as an array in index order, and `changelogUrl` as a string or null. The URLs MUST be same-origin API paths that change when the listing `version` changes. A plugin installed with `source` `LOCAL`, or without an index entry, MUST have no URLs.

#### Scenario: Registry plugin before installation
- **WHEN** the index lists an icon and two screenshots for `poll-plugin`, which is not installed
- **THEN** its item has a non-null `iconUrl` and two `screenshotUrls`

#### Scenario: Local plugin
- **WHEN** a local plugin has the same id as a registry plugin with listing files
- **THEN** `iconUrl` and `changelogUrl` are null and `screenshotUrls` is empty

### Requirement: API serves listing files to admins
The API MUST serve a listed file at `GET /api/v1/plugins/:pluginId/listing/icon`, `/listing/screenshots/:position`, counted from 0, and `/listing/changelog`, reading it from the configured registry repository. A file the index does not list MUST respond `404` and `NOT_FOUND`, and an unreadable index `503` and `PLUGIN_REGISTRY_UNAVAILABLE`. A `USER` MUST receive `403` and `AUTH_INSUFFICIENT_ROLE`, and a missing session `401`.

#### Scenario: Private registry
- **WHEN** the registry repository is private, a token is set and an admin requests a listed icon
- **THEN** the response is `200` with the image, and the token appears in no response or log

#### Scenario: Position out of range
- **WHEN** a plugin has one screenshot and an admin requests position `1`
- **THEN** the response is `404` and `NOT_FOUND`

#### Scenario: User forbidden
- **WHEN** a `USER` requests a listed icon
- **THEN** the response is `403` and `AUTH_INSUFFICIENT_ROLE`

### Requirement: Served listing files are checked
An icon or screenshot MUST be served only when its content is PNG or WebP and at most 256 KiB or 2 MiB respectively, and a changelog only when at most 256 KiB. A file that fails a check or cannot be downloaded MUST respond `502` and `PLUGIN_DOWNLOAD_FAILED`. Responses MUST set `X-Content-Type-Options: nosniff` and private caching, an image with its detected type and a changelog as `text/plain`.

#### Scenario: SVG listed as an image
- **WHEN** the listed icon holds SVG text
- **THEN** the response is `502` and `PLUGIN_DOWNLOAD_FAILED` and the content is not sent

#### Scenario: Oversized changelog
- **WHEN** the listed changelog is larger than 256 KiB
- **THEN** the response is `502` and `PLUGIN_DOWNLOAD_FAILED`

#### Scenario: Changelog is not rendered by the browser
- **WHEN** an admin opens the changelog URL directly
- **THEN** the content is shown as plain text and no script runs
