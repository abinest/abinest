---
"@abinest/contracts": minor
"@abinest/api": minor
---

**Breaking:** admins manage instance settings in the panel, under Settings, and changes apply without a restart.

- These variables are no longer read: `SESSION_TTL_DAYS`, `SESSION_IDLE_HOURS`, `MAIL_ENABLED`, `MAIL_HOST`, `MAIL_PORT`, `MAIL_SECURE`, `MAIL_USER`, `MAIL_PASSWORD`, `MAIL_FROM`, `MAIL_APP_NAME`, `NOTIFICATION_ENABLED`, `NOTIFICATION_EMAIL_ENABLED`, `PLUGIN_REGISTRY_REPO`, `PLUGIN_REGISTRY_TOKEN`, `PLUGIN_REGISTRY_CACHE_TTL_SECONDS`, `UPDATE_CHECK_ENABLED` and `STORAGE_PRESIGN_EXPIRES_SECONDS`. Their values are not imported and no warning is logged. After the upgrade, mail is off and the plugin registry has no token until an admin sets them. The update check is on, even if it was turned off before. The SMTP port now defaults to `587` instead of `1025`.
- New optional env: `SETTINGS_ENCRYPTION_KEY` (at least 32 characters) encrypts the SMTP password and the plugin registry token. Without it they cannot be saved. Secrets are never returned by the API.
- Update your Compose or stack file, so that `SETTINGS_ENCRYPTION_KEY` reaches the API.
- The database migration adds the `system_settings` table.
- Notifications are always on. Each one is shown in the app, and is also emailed when mail and notification email are both enabled. `REDIS_URL` is now optional for notifications: with it they are delivered through a queue with retries, without it the API delivers them itself, once. If `REDIS_URL` was set only for the realtime adapter, notifications now use the queue too.
- Presigned URL support is removed from the storage service. The app did not use it.
- New admin-only endpoints: `GET /api/v1/system/settings`, `PATCH /api/v1/system/settings/:group` and `POST /api/v1/system/settings/mail/test`.
- `@abinest/contracts` removes `channels` from `notifyInputSchema` and `NotifyInput`. It adds the system settings schemas and the `MAIL_DISABLED` and `SETTINGS_SECRET_KEY_MISSING` error codes.
