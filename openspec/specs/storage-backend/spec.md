# storage-backend Specification

## Purpose

Defines where the API stores object bytes for files, message attachments and avatars, how an operator chooses between the local filesystem and an S3-compatible bucket, and what each backend guarantees.

## Requirements

### Requirement: Storage is always available
The API MUST always provide object storage. File upload and read, message attachments, and avatar upload, read and delete MUST be available on every install, whichever driver is configured. No environment variable MUST turn storage off.

#### Scenario: Fresh install without storage variables
- **WHEN** the API starts with no `STORAGE_*` variable set
- **THEN** boot succeeds, `POST /files` accepts an allowed file, and avatar upload succeeds

### Requirement: Operator selects the driver explicitly
The API MUST read `STORAGE_DRIVER` with the values `fs` and `s3`. When it is unset or empty, the driver MUST be `fs`. Any other value MUST fail boot with a message naming `STORAGE_DRIVER`. The driver MUST NOT be inferred from other variables.

#### Scenario: Default driver
- **WHEN** `STORAGE_DRIVER` is unset
- **THEN** the API stores objects on the filesystem

#### Scenario: S3 selected
- **WHEN** `STORAGE_DRIVER=s3` and every required S3 variable is set
- **THEN** the API stores objects in the configured bucket

#### Scenario: Unknown driver
- **WHEN** `STORAGE_DRIVER=gcs`
- **THEN** boot fails and the error names `STORAGE_DRIVER`

### Requirement: The S3 driver requires its connection variables
When the driver is `s3`, `STORAGE_ENDPOINT` (a URL), `STORAGE_BUCKET`, `STORAGE_ACCESS_KEY_ID` and `STORAGE_SECRET_ACCESS_KEY` MUST be set and non-empty, or boot MUST fail with a message naming each missing variable. `STORAGE_REGION` MUST default to `us-east-1` and `STORAGE_FORCE_PATH_STYLE` MUST default to `true`. When the driver is `fs`, none of these MUST be required.

#### Scenario: Missing bucket
- **WHEN** `STORAGE_DRIVER=s3` and `STORAGE_BUCKET` is unset
- **THEN** boot fails and the error names `STORAGE_BUCKET`

#### Scenario: FS ignores S3 requirements
- **WHEN** `STORAGE_DRIVER=fs` and no S3 variable is set
- **THEN** boot succeeds

### Requirement: Unused S3 variables under the FS driver are reported
When the driver is `fs` and any of `STORAGE_ENDPOINT`, `STORAGE_BUCKET`, `STORAGE_ACCESS_KEY_ID` or `STORAGE_SECRET_ACCESS_KEY` is set, the API MUST log one warning at boot that names the set variables, without their values, and says that `STORAGE_DRIVER=s3` selects the bucket. Boot MUST NOT fail.

#### Scenario: Forgotten driver
- **WHEN** `STORAGE_DRIVER` is unset and `STORAGE_BUCKET` and `STORAGE_ENDPOINT` are set
- **THEN** boot succeeds, objects are stored on the filesystem, and one warning names both variables

#### Scenario: Secret value is not logged
- **WHEN** the FS driver is active and `STORAGE_SECRET_ACCESS_KEY` is set
- **THEN** the warning names `STORAGE_SECRET_ACCESS_KEY` and does not contain its value

### Requirement: Removed storage variables are ignored
`STORAGE_ENABLED` and `STORAGE_PUBLIC_URL` MUST NOT be read. A leftover value of either MUST NOT fail boot, MUST NOT change the driver, and MUST NOT be logged.

#### Scenario: Upgrade with storage disabled
- **WHEN** the API starts with `STORAGE_ENABLED=false` and no `STORAGE_DRIVER`
- **THEN** boot succeeds and objects are stored on the filesystem

#### Scenario: Upgrade with storage enabled but no driver
- **WHEN** the API starts with `STORAGE_ENABLED=true`, all S3 variables set, and no `STORAGE_DRIVER`
- **THEN** the driver is `fs` and the unused S3 variables warning is logged

### Requirement: The FS driver stores objects under one root directory
The FS driver MUST store each object as a file under the root directory `STORAGE_DIR`. When unset, the root MUST be `data/storage` under the API package root, next to the default plugins directory, which is `/app/data/storage` in the API image. A relative `STORAGE_DIR` MUST resolve against the working directory. The API MUST create the root when missing and MUST fail boot when it cannot be created or written.

#### Scenario: Default root in the image
- **WHEN** the API image runs with the FS driver and `STORAGE_DIR` unset
- **THEN** an uploaded file's bytes are written under `/app/data/storage`

#### Scenario: Default root in local development
- **WHEN** the API runs from the repository with the FS driver and `STORAGE_DIR` unset
- **THEN** an uploaded file's bytes are written under `apps/api/data/storage`

#### Scenario: Unwritable root
- **WHEN** the FS driver is active and `STORAGE_DIR` points to a directory the API cannot write
- **THEN** boot fails and the error names `STORAGE_DIR`

### Requirement: FS object keys cannot leave the root
The FS driver MUST reject an object key that is empty, is absolute, has a `/`-separated segment that is empty or starts with `.` (which covers `.` and `..`), contains a backslash or a NUL byte, or resolves to a path outside the root. A rejected key MUST fail with `STORAGE_OPERATION_FAILED` and MUST NOT read, write or delete any file.

#### Scenario: Traversal key
- **WHEN** a write is attempted with key `../../etc/passwd`
- **THEN** it fails with `STORAGE_OPERATION_FAILED` and no file outside the root is touched

### Requirement: FS writes are atomic
An FS write MUST make the object visible only after all of its bytes are stored. A failed or interrupted write MUST NOT leave a partial object under the key, and MUST leave any previous object under that key unchanged. A successful write to an existing key MUST replace it.

#### Scenario: Replace an avatar
- **WHEN** a new avatar is stored under a key that already holds the previous avatar
- **THEN** a later read returns the new bytes

#### Scenario: Failed stream
- **WHEN** the body stream of a write errors part way
- **THEN** the write fails and a read of that key returns the previous object or not found

### Requirement: Reads return the body and its size
Reading an object MUST return its bytes as a stream and its size in bytes on both drivers. Reading a key with no object MUST fail with `STORAGE_OBJECT_NOT_FOUND`. Content type MUST come from the caller's own records, not from the storage backend.

#### Scenario: Read missing key
- **WHEN** a read targets a key with no stored object
- **THEN** it fails with `STORAGE_OBJECT_NOT_FOUND`

#### Scenario: Size matches stored bytes
- **WHEN** a 100 KB file is stored and then read
- **THEN** the returned size is the stored byte count and the stream yields the same bytes

### Requirement: Deletes are idempotent
Deleting one key or a list of keys MUST succeed when some or all keys have no object. Deleting an empty list MUST do nothing. On the FS driver, deleting an object MUST NOT remove the root directory.

#### Scenario: Delete a missing key
- **WHEN** a delete targets a key with no stored object
- **THEN** it succeeds

#### Scenario: Delete many with a missing key
- **WHEN** a delete of three keys includes one key that has no object
- **THEN** it succeeds and the other two objects are removed

### Requirement: Storage offers only server-side byte operations
The storage abstraction MUST offer exactly four operations: write an object, read an object, delete an object, and delete several objects. It MUST NOT offer presigned URLs, public URLs, listing, or metadata-only reads. No API response MUST include a storage URL, bucket name, file path or object key.

#### Scenario: No public link
- **WHEN** a signed-in caller uploads a file on either driver
- **THEN** the response has no storage URL, path or object key

### Requirement: Objects are not moved between drivers
Changing `STORAGE_DRIVER` MUST NOT copy, move or delete existing objects. Objects written under the previous driver MUST be reported as not found under the new driver until an operator copies them.

#### Scenario: Switch from fs to s3
- **WHEN** a file was uploaded with the FS driver and the API restarts with `STORAGE_DRIVER=s3` and an empty bucket
- **THEN** reading that file's content responds with `404`
