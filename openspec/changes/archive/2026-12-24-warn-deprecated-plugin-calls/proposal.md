# Proposal

## Why

A plugin developer learns that a plugin uses a deprecated API only when the release that removes it breaks the plugin. The deprecation policy of epic #144 announces each removal in an earlier release, but nothing at run time shows which plugins are affected. This change is issue #149.

## What Changes

- Host developers get a `warnDeprecated` function, one for the server plugin context and one for the panel plugin context. They call it inside the implementation of a context function when they deprecate that function.
- When a plugin worker calls a deprecated context function, the API logs one warning per plugin and function until the API restarts. A reload of the plugin does not repeat it.
- When a panel plugin calls a deprecated context function, the browser console shows one warning per plugin and function until the page is loaded again.
- Each warning names the plugin and the function, and carries the guidance of the function's `@deprecated` tag. The call itself works as before.
- The deprecation steps in the `@abinest/api-baseline` README tell host developers to add the call together with the tag.

No context function is deprecated today, so this change produces no warning by itself.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `plugins`: the API warns when a plugin worker calls a deprecated context function.
- `plugin-panel-ui`: the panel warns when a panel plugin calls a deprecated context function.

## Impact

- `apps/api`: a new function in the plugin worker, a new event from the worker to the host, and the logging in the plugin host.
- `apps/panel`: a new function in `src/lib`.
- `packages/api-baseline`: README only.
- Plugin SDKs and `@abinest/contracts`: no change. The baseline check is not affected.
- No database change.
- Out of scope:
  - an admin UI for these warnings;
  - warnings at build time (#150);
  - functions that a plugin bundles from an SDK, such as `escapeMessageText`. The host cannot see those calls;
  - deprecated fields that are not functions, which are reported only at build time;
  - a check that every tagged function calls `warnDeprecated`.
