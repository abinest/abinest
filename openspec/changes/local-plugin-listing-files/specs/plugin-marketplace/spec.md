# Spec Delta

## MODIFIED Requirements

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
