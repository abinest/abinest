---
"@abinest/api": minor
"@abinest/contracts": minor
"@abinest/panel": minor
---

**Breaking:** `JWT_ACCESS_SECRET` is now `APP_SECRET`, and it is the only server secret.

- Rename the variable in your environment and download the new Compose or stack file. It must be at least 32 random characters, for example from `openssl rand -base64 48`. The old name is not read, and the API does not start without `APP_SECRET`.
- The API derives a separate key from `APP_SECRET` for each use: CSRF cookies, search cursors, email codes and the encryption of the SMTP password and the plugin registry token. If you change `APP_SECRET`, enter those two secrets again.
- Reload panel tabs that were open during the upgrade; saving fails until you do. Users stay signed in.
- If you ran a build from `main`: `SETTINGS_ENCRYPTION_KEY` is no longer used, so enter a saved SMTP password and registry token again, and request a new code if one was pending. `secretsWritable` is removed from `GET /system/settings`, as is the `SETTINGS_SECRET_KEY_MISSING` error code. None of this is in 0.1.0.
- The unused `@nestjs/jwt`, `@nestjs/passport`, `passport` and `passport-jwt` dependencies are removed from the API.
