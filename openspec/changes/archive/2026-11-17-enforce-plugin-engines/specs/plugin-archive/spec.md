# Spec Delta

## MODIFIED Requirements

### Requirement: Pack validates the manifest
`abinest pack` MUST parse `plugin.json` with the same manifest rules as `abinest build`, including the required `engines.core` and `engines.sdk` semver ranges, and MUST apply the same SDK range check as `abinest build`. It MUST NOT compare the manifest `id` with the plugin folder name, so the plugin root may have any name. A missing or invalid manifest, or an `engines.sdk` range that the SDK resolved from the plugin root does not satisfy, MUST exit non-zero and MUST NOT write an archive or checksum file.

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
- **WHEN** `abinest pack` runs in a plugin root whose resolved `@abinest/plugin-sdk-server` version is `0.3.0` and `engines.sdk` is `"^0.1.0"`
- **THEN** the command exits non-zero and no `.tgz` or `.tgz.sha256` file is written

#### Scenario: Unknown SDK does not block pack
- **WHEN** `abinest pack` runs in a valid plugin root where `@abinest/plugin-sdk-server` cannot be resolved
- **THEN** a warning is printed, the SDK check is skipped, and the archive and checksum are written
