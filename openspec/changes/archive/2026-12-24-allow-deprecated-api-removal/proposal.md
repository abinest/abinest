# Proposal

## Why

`abinest-api-baseline check` fails every removal from the plugin SDK types, including one that follows the deprecation policy of epic #144. The only way past it is an entry in `accepted.json`, which records a reason but checks nothing. An API can therefore be removed without an earlier deprecation or a raised floor, and plugins that still use it break. This change is issue #148.

## What Changes

- The check tells removals apart from other differences. A removal is an export, a field, a method, or a member of an exported literal union that the baseline has and the current types do not. Fields and methods of inline object types count, such as `users.search` in `PluginAppCtx`.
- A removal passes when both hold:
  - the item is marked `@deprecated <version>` in the baseline;
  - `PLUGIN_MIN_SUPPORTED_VERSION` (the floor) is at least `<version>`.
- When the floor is lower, the check fails and names the floor the removal needs. It never changes the floor. The pull request that removes the API raises it.
- `accepted.json` no longer covers removals. An entry still covers the other differences of its export, such as a widened union.
- Members of a literal union are deprecated with a `@deprecated` comment above the member. TypeScript does not treat such a comment as a tag, so the check reads it itself. The union definitions in the SDKs do not change.
- The check fails when a `@deprecated` tag in the current SDK declarations, or in the contracts declarations they load, does not start with an `X.Y.Z` version.
- `PanelSlotId` is derived from the keys of `PanelSlotProps`, and `PANEL_SLOT_IDS` becomes a `readonly PanelSlotId[]`. Tagging the slot's field in `PanelSlotProps` is then enough to deprecate a slot. An `as const` array cannot carry the tag, because the build drops comments on its elements.
- An optional field removed from an inline object type now fails the check. #147 listed this as a known limit.
- Issues #148 and #154 are updated to match these rules before the pull request opens.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `plugin-api-baseline`: a deprecated item can be removed once the floor allows it, accepted entries no longer cover removals, inline object types are checked for removed fields, deprecation tags must carry a version, and a slot is deprecated through its slot props.

## Impact

- `packages/api-baseline`: removal detection, the floor rule, the tag check, the report and the README. New dependencies: `@abinest/contracts` (for the floor) and `semver`.
- `packages/plugin-sdk-panel`: the types of `PanelSlotId` and `PANEL_SLOT_IDS`. Their values do not change. Code that relied on `PANEL_SLOT_IDS` being a tuple sees an array type.
- `packages/plugin-sdk-server`, `packages/contracts`: no source change. The floor stays `0.2.0`, because this change removes no plugin API.
- CI: no new step. The rules run in the existing `api:check` step.
- `RELEASING.md` and the failure text describe how a removal is made.
- No database change.
- Out of scope:
  - warnings at build time (#150) and run time (#149);
  - the agent skill (#154);
  - the public compatibility page (abinest/docs#32);
  - making the Zod-derived contract fields deprecatable in advance.
