# Spec Delta

## MODIFIED Requirements

### Requirement: Caller uploads own avatar
A signed-in caller MUST be able to upload one image as multipart bytes for their avatar. On success the system MUST decode the image, produce exactly the catalog profiles `thumb` and `sm` through the image-process capability, store those webp bytes under stable per-user object keys for those profiles, set `User.avatarUpdatedAt` to the current time, and return the public user. The system MUST NOT create a `File` row. The upload MUST use the `image` preset of the upload-policy capability: an upload whose MIME type is not `image/jpeg`, `image/png`, `image/gif`, or `image/webp` MUST be rejected with `422` and `FILE_TYPE_NOT_ALLOWED` and MUST NOT change storage or `avatarUpdatedAt`. An upload larger than 5242880 bytes MUST be rejected with `422` and `FILE_TOO_LARGE`. A request with no file part MUST be rejected with `422` and `VALIDATION_FAILED`. When image processing fails, the system MUST reject with `IMAGE_PROCESS_FAILED` and MUST NOT leave a partial avatar or update `avatarUpdatedAt`. A request without a valid session MUST be rejected with `401`. The avatar upload route MUST be available whichever storage driver is configured.

#### Scenario: Avatar upload succeeds
- **WHEN** a signed-in caller uploads a valid PNG under the size limit
- **THEN** `thumb` and `sm` webp objects are stored, `avatarUpdatedAt` is set, no `File` row is created, and the public user is returned

#### Scenario: Replace avatar
- **WHEN** a signed-in caller who already has an avatar uploads a new valid image
- **THEN** the previous avatar objects are replaced, `avatarUpdatedAt` is updated, and a later avatar read returns the new bytes

#### Scenario: Disallowed type
- **WHEN** a signed-in caller uploads `application/pdf` as an avatar
- **THEN** the system responds with `422` and `FILE_TYPE_NOT_ALLOWED` and does not change `avatarUpdatedAt`

#### Scenario: Too large
- **WHEN** a signed-in caller uploads a 6 MiB PNG as an avatar
- **THEN** the system responds with `422` and `FILE_TOO_LARGE` and does not change `avatarUpdatedAt`

#### Scenario: Process failure
- **WHEN** the uploaded bytes cannot be decoded as an image
- **THEN** the system responds with `IMAGE_PROCESS_FAILED` and does not set a new avatar

#### Scenario: Upload with the default driver
- **WHEN** no storage variable is configured and a signed-in caller uploads a valid PNG
- **THEN** `thumb` and `sm` objects are stored and `avatarUpdatedAt` is set
