## ADDED Requirements

### Requirement: Pack warns about an engines upper bound
`abinest pack` MUST print a warning for each of `engines.core` and `engines.sdk` whose range excludes every version above some version, naming the field and the range and suggesting a `>=` range that starts at the range's lower bound. A range with at least one alternative that has no upper limit MUST NOT be warned about. The warning MUST NOT fail the command.

#### Scenario: Caret range
- **WHEN** `abinest pack` runs on a valid plugin whose `engines.core` is `"^0.2.0"`
- **THEN** a warning names `engines.core` and `^0.2.0` and suggests `>=0.2.0`, and the archive and checksum are written

#### Scenario: Open range
- **WHEN** `abinest pack` runs on a valid plugin whose `engines` is `{ "core": ">=0.2.0", "sdk": ">=0.2.0" }`
- **THEN** no upper-bound warning is printed

#### Scenario: Alternative without an upper limit
- **WHEN** `abinest pack` runs on a valid plugin whose `engines.sdk` is `"^0.2.0 || >=1.0.0"`
- **THEN** no upper-bound warning is printed for `engines.sdk`

## MODIFIED Requirements

### Requirement: Pack validates the manifest
`abinest pack` MUST parse `plugin.json` with the same manifest rules as `abinest build`, including the required `engines.core` and `engines.sdk` semver ranges, and MUST apply the same SDK lower-bound check as `abinest build`. It MUST NOT compare the manifest `id` with the plugin folder name, so the plugin root may have any name. A missing or invalid manifest, or a resolved SDK older than the lower bound of `engines.sdk`, MUST exit non-zero and MUST NOT write an archive or checksum file.

#### Scenario: Folder name mismatch
- **WHEN** `abinest pack` runs in folder `hello-copy` whose `plugin.json` id is `hello`
- **THEN** the command exits 0 and `hello-<version>.tgz` is written, named from the manifest and not from the folder

#### Scenario: Invalid manifest
- **WHEN** `abinest pack` runs in a plugin root whose `plugin.json` is missing or does not satisfy the manifest rules
- **THEN** the command exits non-zero and no `.tgz` or `.tgz.sha256` file is written

#### Scenario: Missing engines
- **WHEN** `abinest pack` runs in a plugin root whose `plugin.json` has no `engines`
- **THEN** the command exits non-zero and no `.tgz` or `.tgz.sha256` file is written

#### Scenario: Invalid engines range
- **WHEN** `abinest pack` runs in a plugin root whose `plugin.json` has `engines.sdk` set to `"not a range"`
- **THEN** the command exits non-zero and no `.tgz` or `.tgz.sha256` file is written

#### Scenario: SDK range not satisfied
- **WHEN** `abinest pack` runs in a plugin root whose resolved `@abinest/plugin-sdk-server` version is `0.2.0` and `engines.sdk` is `">=0.3.0"`
- **THEN** the command exits non-zero and no `.tgz` or `.tgz.sha256` file is written

#### Scenario: Unknown SDK does not block pack
- **WHEN** `abinest pack` runs in a valid plugin root where `@abinest/plugin-sdk-server` cannot be resolved
- **THEN** a warning is printed, the SDK check is skipped, and the archive and checksum are written

### Requirement: Pack requires listing information
`abinest pack` MUST require `name`, `description` and `category` in `plugin.json`, with `category` taken from the fixed category list. It MUST require `engines.core` and `engines.sdk` ranges whose lower bounds are at or above the minimum supported version, and MUST name the field, the range and the minimum supported version for each one that is not. `abinest build` and `abinest watch` MUST NOT require any of these.

#### Scenario: Category outside the list
- **WHEN** `plugin.json` has `category` `security`
- **THEN** pack exits non-zero, names `category`, and writes no archive or checksum file

#### Scenario: Core range allows an old host
- **WHEN** `engines.core` is `^0.1.0`, `*` or `>=0.1.0`
- **THEN** pack exits non-zero and names `engines.core` and `0.2.0`

#### Scenario: SDK range starts below the minimum supported version
- **WHEN** `engines.core` is `>=0.2.0` and `engines.sdk` is `^0.1.0`
- **THEN** pack exits non-zero and names `engines.sdk` and `0.2.0`

#### Scenario: Range that matches no version
- **WHEN** `engines.core` is `>1.0.0 <0.5.0`
- **THEN** pack exits non-zero and names `engines.core`

#### Scenario: Build without listing information
- **WHEN** `abinest build` runs on a plugin with no `name`
- **THEN** the build succeeds
