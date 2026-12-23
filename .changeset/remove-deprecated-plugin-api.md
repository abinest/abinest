---
"@abinest/api-baseline": minor
"@abinest/plugin-sdk-panel": minor
---

An item can be removed from the plugin SDKs only after an earlier release deprecated it and the minimum supported version has reached the version in its `@deprecated` tag.

- `abinest-api-baseline check` applies the rule to exports, fields, methods, values of exported literal unions and panel slots. When the minimum supported version is too low, the check names the version it needs.
- An entry in `accepted.json` no longer covers a removal. It still covers other type differences of its export, such as a widened union.
- Every `@deprecated` tag has to start with a full version, such as `@deprecated 0.4.0 Use X.`. The check fails otherwise.
- A deprecated value of a literal union, such as an HTTP method, shows no warning in the editor. The release notes announce it.
- `PANEL_SLOT_IDS` in `@abinest/plugin-sdk-panel` has the type `readonly PanelSlotId[]` in place of a tuple. Its values do not change. Code that relies on the tuple type, such as its fixed length, needs an update.
- This change removes no plugin API, and the minimum supported version stays `0.2.0`.
- No database migration.
