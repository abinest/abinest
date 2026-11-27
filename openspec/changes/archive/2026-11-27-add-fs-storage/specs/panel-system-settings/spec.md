# Spec Delta

## MODIFIED Requirements

### Requirement: About tab is read-only
The About tab MUST show the core version, the update status when known, `NODE_ENV`, the storage driver (local filesystem or S3-compatible bucket), whether realtime Redis is enabled, and the notification delivery backend (queue with retries when Redis is configured, in-process otherwise). It MUST NOT offer controls that change them.

#### Scenario: Storage enabled
- **WHEN** `runtime.storageDriver` is `s3`
- **THEN** About shows the S3-compatible bucket as the storage driver and has no control to change it

#### Scenario: Filesystem driver shown
- **WHEN** `runtime.storageDriver` is `fs`
- **THEN** About shows the local filesystem as the storage driver

#### Scenario: Backend without Redis
- **WHEN** `runtime.notificationBackend` is `in-process`
- **THEN** About says notifications are delivered in the API process and shows no retry information
