---
"@abinest/api-baseline": minor
"@abinest/plugin-sdk-server": minor
"@abinest/plugin-sdk-panel": minor
---

The types of both plugin SDKs are checked against the last release on every pull request, so a change that would break existing plugins fails before it is merged.

- New package `@abinest/api-baseline` with the `abinest-api-baseline` command. `update` records the type declarations and peer dependencies of a built package, and `check` compares the current ones with them. Plugins do not need to install it.
- In the SDK types, functions that abinest provides, such as `app.routes.register` and `ctx.slots.register`, are now declared as properties. TypeScript compares their parameters more strictly, so a hand-written stand-in for `PluginAppCtx` or `PanelPluginCtx`, for example in a test, can show a type error it did not show before.
- Functions that a plugin provides, such as `start`, `setup` and a route's `handle`, are declared as methods. Plugin code does not change, whether it uses `start(app) {}` or `start: (app) => {}`.
- Nothing changes at run time.
- No database migration.
