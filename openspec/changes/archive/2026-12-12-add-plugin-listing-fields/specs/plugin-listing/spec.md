# Spec Delta

## Purpose

Defines the listing information that describes a plugin to an admin, and how the host resolves it for installed and registry plugins.

## ADDED Requirements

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
