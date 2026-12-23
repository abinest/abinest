---
"@abinest/api": minor
"@abinest/panel": minor
---

abinest warns when a plugin calls a deprecated function of its context, so a plugin developer sees it before the function is removed.

- The API log names the plugin, the function and what to use in its place, once per plugin and function until the API restarts. Reloading the plugin does not repeat it.
- The browser console shows the same warning for panel plugins, once per plugin and function until the page is loaded again.
- The call itself keeps working as before.
- No function is deprecated yet, so this release logs no such warning.
- No database migration.
