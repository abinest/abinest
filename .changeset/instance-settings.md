---
"@abinest/contracts": minor
"@abinest/api": minor
"@abinest/panel": minor
---

Admins can turn voice calls off and change the API log level in the panel, and the panel shows the configured application name. Upgrading without changing a setting keeps calls and logging as before. There is no database migration and no new environment variable.

- The application name from Settings > General now appears on the sign-in, registration and join pages, at the top of the sidebar and as the browser tab title, not only in email. Anyone who can reach the instance can read it.
- New voice calls setting, on by default. Calls need both the `LIVEKIT_*` variables and this setting. Turning it off blocks new calls only: a call that is ringing or in progress can be answered, declined, reconnected and hung up. Without LiveKit the switch is disabled.
- New log level setting, empty by default. A selected level replaces `LOG_LEVEL` without a restart, and clearing it restores `LOG_LEVEL`. `silent` can only be set through `LOG_LEVEL`.
- New endpoint `GET /api/v1/system/public`, readable without a session, returns `{ appName, callsEnabled }`.
- `GET /api/v1/system/settings` adds the `calls` and `diagnostics` groups, which `PATCH /api/v1/system/settings/:group` accepts, and `runtime.callsConfigured`.
- `@abinest/contracts` adds `publicSettingsSchema`, `settingLogLevelSchema` and the two settings groups.
