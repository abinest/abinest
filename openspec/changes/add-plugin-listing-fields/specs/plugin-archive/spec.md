# Spec Delta

## ADDED Requirements

### Requirement: Pack requires listing information
`abinest pack` MUST require `name`, `description` and `category` in `plugin.json`, with `category` taken from the fixed category list. It MUST require an `engines.core` range that no version below `0.2.0` satisfies. `abinest build` and `abinest watch` MUST NOT require any of these.

#### Scenario: Category outside the list
- **WHEN** `plugin.json` has `category` `security`
- **THEN** pack exits non-zero, names `category`, and writes no archive or checksum file

#### Scenario: Core range allows an old host
- **WHEN** `engines.core` is `^0.1.0`, `*` or `>=0.1.0`
- **THEN** pack exits non-zero and names `engines.core`

#### Scenario: Build without listing information
- **WHEN** `abinest build` runs on a plugin with no `name`
- **THEN** the build succeeds

### Requirement: Pack requires listing images
`abinest pack` MUST require `icon.png` in the plugin root, a regular PNG file of at most 256 KiB, and a `screenshots/` folder with 1 to 8 non-hidden files. Each screenshot MUST be a regular file named `.png` or `.webp`, hold that format, and be at most 2 MiB. These files MUST NOT be added to the archive.

#### Scenario: Complete listing
- **WHEN** a plugin has all listing fields, a valid `icon.png` and one valid screenshot
- **THEN** pack succeeds and the archive holds neither of the two images

#### Scenario: SVG renamed to PNG
- **WHEN** `icon.png` holds SVG text
- **THEN** pack exits non-zero and names `icon.png`

#### Scenario: Oversized screenshot
- **WHEN** `screenshots/home.png` is larger than 2 MiB
- **THEN** pack exits non-zero and names `screenshots/home.png`

#### Scenario: Unexpected file
- **WHEN** `screenshots/` holds `notes.txt`
- **THEN** pack exits non-zero and names `screenshots/notes.txt`

### Requirement: Pack reports every listing problem at once
When listing items are missing or invalid, `abinest pack` MUST fail with one message that names each of them with its reason.

#### Scenario: Several items missing
- **WHEN** a plugin has no `description`, no `icon.png` and no `screenshots/`
- **THEN** the message names `description`, `icon.png` and `screenshots/`
