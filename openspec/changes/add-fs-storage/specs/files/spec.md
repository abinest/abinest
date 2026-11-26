# Spec Delta

## MODIFIED Requirements

### Requirement: Clients never call the storage backend
File bytes MUST enter and leave the system only through the file HTTP API or server-side services that use the storage abstraction. A successful upload or download response MUST NOT include a presigned URL, a public URL, a bucket name, an object endpoint, a filesystem path, or `storageKey`. File write and read routes MUST be available on every install, whichever storage driver is configured.

#### Scenario: Response has no storage URL
- **WHEN** a signed-in caller uploads a valid file
- **THEN** the JSON body has no URL pointing at the storage backend and no `storageKey`

#### Scenario: Storage disabled
- **WHEN** the API runs with a leftover `STORAGE_ENABLED=false` and no other storage variable, and a signed-in caller uploads an allowed file
- **THEN** the response is `201` and a `File` row is persisted
