# Spec Delta

## MODIFIED Requirements

### Requirement: Pack validates the manifest
`abinest pack` MUST parse `plugin.json` with the same manifest rules as `abinest build`, including the required `engines.core` and `engines.sdk` semver ranges. It MUST NOT compare the manifest `id` with the plugin folder name, so the plugin root may have any name. A missing or invalid manifest MUST exit non-zero and MUST NOT write an archive or checksum file.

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
