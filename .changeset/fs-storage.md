---
"@abinest/contracts": minor
"@abinest/api": minor
---

**Breaking:** file storage is always on, and it uses the local filesystem unless you choose a bucket. Uploads, message attachments and avatars now work on every install.

- **If you use a bucket, set `STORAGE_DRIVER=s3` before you upgrade.** Without it the API still starts, saves new files to the local filesystem and reports the files in your bucket as not found. It logs a warning that names the S3 variables it ignores.
- New optional env: `STORAGE_DRIVER` (`fs`, the default, or `s3`) and `STORAGE_DIR` (the `fs` directory, `/app/data/storage` in the image). More than one API replica needs `s3` or a shared volume. Back up the directory together with the database.
- `STORAGE_ENABLED` and `STORAGE_PUBLIC_URL` are no longer read. The bucket does not need public access.
- Update your Compose or stack file, so that `STORAGE_DRIVER` reaches the API.
- Changing the driver does not move existing files.
- `@abinest/contracts` replaces `runtime.storageEnabled` in the system settings response with `runtime.storageDriver` (`fs` or `s3`).
