# plugin-archive Specification

## Purpose

Defines the `abinest pack` command and the plugin archive it produces. The archive is a single file that carries a built plugin, so a host can later download and install it without running a package manager.

## Requirements

### Requirement: Pack writes a plugin archive
`abinest pack` run in a plugin root MUST write a gzip-compressed tar archive named `<id>-<version>.tgz`, where `id` and `version` come from `plugin.json`. It MUST exit 0 on success and print the archive path and its SHA-256 digest. An existing file at that path MUST be overwritten.

#### Scenario: Hello is packed
- **WHEN** `abinest pack` runs in the hello plugin root whose `plugin.json` has id `hello` and version `0.0.1`
- **THEN** `hello-0.0.1.tgz` exists in the output directory and the command exits 0

#### Scenario: Repeated pack overwrites
- **WHEN** `out/hello-0.0.1.tgz` already exists and `abinest pack` runs again
- **THEN** the command exits 0 and the file holds the new archive

### Requirement: Pack validates the manifest
`abinest pack` MUST parse `plugin.json` with the same manifest rules as `abinest build`, including the required `engines`, and MUST apply the same SDK lower-bound check as `abinest build`. It MUST NOT compare the manifest `id` with the plugin folder name, so the plugin root may have any name. A missing or invalid manifest, or a resolved SDK older than the lower bound of the manifest's engines range, MUST exit non-zero and MUST NOT write an archive or checksum file.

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
- **WHEN** `abinest pack` runs in a plugin root whose `plugin.json` has `engines.abinest` set to `"not a range"`
- **THEN** the command exits non-zero and no `.tgz` or `.tgz.sha256` file is written

#### Scenario: Both engines forms
- **WHEN** `abinest pack` runs in a plugin root whose `plugin.json` has `engines` `{ "abinest": ">=0.3.0", "core": ">=0.3.0", "sdk": ">=0.3.0" }`
- **THEN** the command exits non-zero and no `.tgz` or `.tgz.sha256` file is written

#### Scenario: SDK range not satisfied
- **WHEN** `abinest pack` runs in a plugin root whose resolved `@abinest/plugin-sdk-server` version is `0.2.0` and `engines.abinest` is `">=0.3.0"`
- **THEN** the command exits non-zero and no `.tgz` or `.tgz.sha256` file is written

#### Scenario: Unknown SDK does not block pack
- **WHEN** `abinest pack` runs in a valid plugin root where `@abinest/plugin-sdk-server` cannot be resolved
- **THEN** a warning is printed, the SDK check is skipped, and the archive and checksum are written

### Requirement: Pack builds the plugin first
`abinest pack` MUST run the same build as `abinest build` before it collects files, so the archive always reflects the current sources. If the build fails, the command MUST exit non-zero and MUST NOT write an archive or checksum file. A stale `dist/` from an earlier build MUST NOT end up in the archive.

#### Scenario: Unbuilt plugin is built then packed
- **WHEN** `abinest pack` runs in a valid plugin root that has sources and no `dist/`
- **THEN** `dist/index.js` is built, the archive is written, and the command exits 0

#### Scenario: Build failure stops the pack
- **WHEN** `abinest pack` runs in a plugin root whose `src/index.ts` has a syntax error
- **THEN** the command exits non-zero and no `.tgz` or `.tgz.sha256` file is written

### Requirement: Archive holds the manifest and server build
Every archive MUST contain `plugin.json` and `dist/index.js`. It MUST contain `dist/index.js.map` when that file exists.

#### Scenario: Server-only plugin
- **WHEN** a plugin whose manifest omits `ui` and `storage` is packed after `abinest build`
- **THEN** the archive lists exactly `dist/index.js`, `dist/index.js.map`, and `plugin.json`

### Requirement: Archive holds the panel build only for UI plugins
When the manifest sets `ui` true, the archive MUST contain `dist/ui.js`, and MUST contain `dist/ui.css` when that file exists. When `ui` is omitted or false, the archive MUST NOT contain `dist/ui.js` or `dist/ui.css`, even if they exist on disk.

#### Scenario: Stale panel build is left out
- **WHEN** the manifest omits `ui` and an old `dist/ui.js` is on disk
- **THEN** the archive does not contain `dist/ui.js`

### Requirement: Archive holds Prisma files only for storage plugins
When the manifest sets `storage` true, the archive MUST contain `prisma.config.ts` and `prisma/schema.prisma`, and pack MUST exit non-zero without an archive if either is missing. It MUST contain every non-hidden file under `prisma/migrations/` when present. When `storage` is omitted or false, the archive MUST NOT contain Prisma files.

#### Scenario: Hello carries its migrations
- **WHEN** hello (`storage` true) is packed
- **THEN** the archive contains `prisma.config.ts`, `prisma/schema.prisma`, `prisma/migrations/migration_lock.toml`, and `prisma/migrations/20261112140510_add_hello_calls/migration.sql`

#### Scenario: Storage plugin without schema
- **WHEN** the manifest sets `storage` true and `prisma/schema.prisma` is missing
- **THEN** the command exits non-zero and no `.tgz` file is written

### Requirement: Archive contains nothing else
The archive MUST contain only the files the archive-content requirements name. It MUST NOT contain sources, `node_modules`, `package.json`, generated Prisma client code, earlier archives under `out/`, test files, hidden files, symbolic links, or directory entries.

#### Scenario: Sources and dependencies are left out
- **WHEN** hello is packed with `src/`, `node_modules/`, `src/generated/`, and `.DS_Store` present
- **THEN** the archive contains none of those paths

### Requirement: Archive entries sit at the archive root
Archive entry paths MUST be relative to the plugin root, with no leading `/`, no `..` segment, and no wrapping directory such as `package/` or `<id>/`.

#### Scenario: Manifest is at the root
- **WHEN** the archive is listed
- **THEN** the manifest entry path is exactly `plugin.json`

### Requirement: Archive bytes are deterministic
Packing the same file contents MUST produce byte-identical archives, regardless of file timestamps, owners, permissions, the order files are read in, or the operating system. Entries MUST be sorted by path.

#### Scenario: Touching files keeps the hash
- **WHEN** hello is packed, its `dist/index.js` modification time is changed without changing its content, and hello is packed again
- **THEN** both archives have the same SHA-256 digest

#### Scenario: Same digest across operating systems
- **WHEN** the same built hello files are packed on macOS and on Linux
- **THEN** both archives have the same SHA-256 digest

### Requirement: Pack writes a checksum file
Next to the archive, `abinest pack` MUST write `<id>-<version>.tgz.sha256` with exactly one line: the lowercase hex SHA-256 digest of the archive, two spaces, the archive file name, and a newline, so `sha256sum -c` accepts it. The checksum MUST NOT be stored inside the archive.

#### Scenario: Checksum verifies
- **WHEN** `abinest pack` succeeds and `sha256sum -c hello-0.0.1.tgz.sha256` runs in the output directory
- **THEN** the check reports `hello-0.0.1.tgz: OK`

### Requirement: Pack output directory
Without `--out`, `abinest pack` MUST write the archive and checksum file into `out/` under the plugin root, creating it when missing. With `--out <dir>`, it MUST write both into `<dir>`, resolved against the working directory, and MUST create `<dir>` when missing. `--out` without a value MUST print the usage text and exit non-zero. A failed pack MUST NOT create the output directory.

#### Scenario: Default output directory
- **WHEN** `abinest pack` runs in the hello root without `--out`
- **THEN** `out/hello-0.0.1.tgz` and `out/hello-0.0.1.tgz.sha256` exist under the plugin root and the plugin root itself holds no `.tgz`

#### Scenario: Custom output directory
- **WHEN** `abinest pack --out ../artifacts` runs in the hello root and `../artifacts` does not exist
- **THEN** `../artifacts/hello-0.0.1.tgz` and `../artifacts/hello-0.0.1.tgz.sha256` exist

#### Scenario: Missing out value
- **WHEN** `abinest pack --out` runs with no directory
- **THEN** the command prints the usage text and exits non-zero

### Requirement: Usage lists pack
The CLI usage text MUST list `pack` with its `--out <dir>` option. An unknown command MUST still print the usage text and exit non-zero.

#### Scenario: Unknown command
- **WHEN** `abinest unknown` runs
- **THEN** the printed usage text includes `pack` and the command exits non-zero

### Requirement: Pack requires listing information
`abinest pack` MUST require `name`, `description` and `category` in `plugin.json`, with `category` taken from the fixed category list. It MUST require the lower bound of the manifest's engines range to be at or above the minimum supported version, and otherwise MUST name the field, the range and the minimum supported version. It MUST NOT check `engines.sdk` against the minimum supported version. `abinest build` and `abinest watch` MUST NOT require any of these.

#### Scenario: Category outside the list
- **WHEN** `plugin.json` has `category` `security`
- **THEN** pack exits non-zero, names `category`, and writes no archive or checksum file

#### Scenario: Abinest range allows an old host
- **WHEN** `engines.abinest` is `^0.1.0`, `*` or `>=0.1.0`
- **THEN** pack exits non-zero and names `engines.abinest` and `0.2.0`

#### Scenario: Core range allows an old host
- **WHEN** `engines` is `{ "core": "^0.1.0", "sdk": "^0.2.0" }`
- **THEN** pack exits non-zero and names `engines.core` and `0.2.0`

#### Scenario: SDK range starts below the minimum supported version
- **WHEN** a valid plugin has `engines` `{ "core": ">=0.2.0", "sdk": "^0.1.0" }` and pack can resolve an SDK at `0.3.0`
- **THEN** pack succeeds and no message names `engines.sdk` and `0.2.0`

#### Scenario: Range that matches no version
- **WHEN** `engines.abinest` is `>1.0.0 <0.5.0`
- **THEN** pack exits non-zero and names `engines.abinest`

#### Scenario: Build without listing information
- **WHEN** `abinest build` runs on a plugin with no `name`
- **THEN** the build succeeds

### Requirement: Pack warns about an engines upper bound
`abinest pack` MUST print a warning when the manifest's engines range excludes every version above some version, naming the field and the range and suggesting a `>=` range: from the range's lower bound for `engines.core`, and from the higher of the lower bound and `0.3.0` for `engines.abinest`. A range with at least one alternative that has no upper limit, and `engines.sdk`, MUST NOT be warned about. The warning MUST NOT fail the command.

#### Scenario: Caret range
- **WHEN** `abinest pack` runs on a valid plugin whose `engines` is `{ "core": "^0.2.0", "sdk": "^0.2.0" }`
- **THEN** one upper-bound warning names `engines.core` and `^0.2.0` and suggests `>=0.2.0`, none names `engines.sdk`, and the archive and checksum are written

#### Scenario: Caret range on the abinest key
- **WHEN** `abinest pack` runs on a valid plugin whose `engines.abinest` is `"^0.4.0"`
- **THEN** a warning names `engines.abinest` and `^0.4.0` and suggests `>=0.4.0`, and the archive and checksum are written

#### Scenario: Caret range on the abinest key below 0.3.0
- **WHEN** `abinest pack` runs on a valid plugin whose `engines.abinest` is `"^0.2.0"`
- **THEN** the upper-bound warning suggests `>=0.3.0`, and the archive and checksum are written

#### Scenario: Open range
- **WHEN** `abinest pack` runs on a valid plugin whose `engines` is `{ "abinest": ">=0.3.0" }`
- **THEN** no upper-bound warning is printed

#### Scenario: Alternative without an upper limit
- **WHEN** `abinest pack` runs on a valid plugin whose `engines.abinest` is `"^0.3.0 || >=1.0.0"`
- **THEN** no upper-bound warning is printed

### Requirement: Pack warns about an abinest range that admits older hosts
`abinest pack` MUST print a warning when `plugin.json` declares `engines.abinest` with a lower bound at or above the minimum supported version and below `0.3.0`. The warning MUST name the range, say that hosts older than `0.3.0` cannot read `engines.abinest`, and suggest `>=0.3.0`. It MUST NOT fail the command, and MUST NOT be printed for `engines.core`.

#### Scenario: Range starts below 0.3.0
- **WHEN** `abinest pack` runs on a valid plugin whose `engines` is `{ "abinest": ">=0.2.0" }`
- **THEN** a warning names `>=0.2.0` and `0.3.0` and suggests `>=0.3.0`, and the archive and checksum are written

#### Scenario: Range starts at 0.3.0
- **WHEN** `abinest pack` runs on a valid plugin whose `engines` is `{ "abinest": ">=0.3.0" }`
- **THEN** no warning about older hosts is printed

#### Scenario: Deprecated form
- **WHEN** `abinest pack` runs on a valid plugin whose `engines` is `{ "core": ">=0.2.0", "sdk": ">=0.2.0" }`
- **THEN** no warning suggests `>=0.3.0`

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
