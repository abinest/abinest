# plugin-api-baseline Specification

## Purpose

Stops a pull request from breaking the types that plugins compile against. It compares the public type declarations and peer dependencies of the plugin SDKs with those of the last release.

## Requirements

### Requirement: Each SDK commits a baseline of its last release
`@abinest/plugin-sdk-server` and `@abinest/plugin-sdk-panel` MUST each commit a baseline. It holds the type declarations the package published in the last release, plus the declarations of every `@abinest/*` workspace package those declarations import. The baseline MUST NOT be part of the published tarball.

#### Scenario: Server baseline includes contract types
- **WHEN** the server SDK baseline is read
- **THEN** it holds the server SDK declarations and the `@abinest/contracts` declarations they import, and its imports of `@abinest/contracts` resolve to that copy rather than the current contracts package

#### Scenario: First baseline comes from 0.2.0
- **WHEN** this change is merged
- **THEN** both SDK baselines hold the declarations built from the `0.2.0` tag

#### Scenario: Baseline is not published
- **WHEN** an SDK tarball is packed
- **THEN** it contains no file from the baseline

### Requirement: Every pull request is checked against the baseline
CI MUST run the baseline check for both SDKs on every pull request. The check MUST fail when an export of the baseline is missing, when the current type of an export is not assignable to its baseline type, or when a field of an exported baseline type no longer exists, optional fields included. Functions, constants and classes MUST be compared by the type of their value. An SDK whose declarations equal its baseline MUST pass without accepted entries.

#### Scenario: Removed export fails
- **WHEN** a pull request removes `escapeMessageText` from the server SDK exports
- **THEN** the check fails and names `escapeMessageText`

#### Scenario: Removed field fails
- **WHEN** a pull request removes a field from `PluginReqCtx`
- **THEN** the check fails and names `PluginReqCtx`

#### Scenario: Removed optional field fails
- **WHEN** a pull request removes the optional `roomKinds` field from `PluginRoute`
- **THEN** the check fails and names `PluginRoute`

#### Scenario: Removed contract field fails
- **WHEN** a pull request removes a field from the contract schema behind `PluginUser`
- **THEN** the check fails and names `PluginUser`

#### Scenario: Removed method fails
- **WHEN** a pull request removes `search` from the `users` lookups of `PluginAppCtx`
- **THEN** the check fails and names `PluginAppCtx`

#### Scenario: New required parameter fails
- **WHEN** a pull request adds a required parameter to an exported function
- **THEN** the check fails and names that function

#### Scenario: Field that may now be null fails
- **WHEN** a pull request changes a field the host passes to a plugin from `string` to `string | null`
- **THEN** the check fails and names the type that holds the field

#### Scenario: Additions pass
- **WHEN** a pull request adds an export, an optional field to an exported type, or an optional parameter to an exported function
- **THEN** the check passes

#### Scenario: New host API passes
- **WHEN** a pull request adds a member to `PluginAppCtx`, `PluginReqCtx` or `PanelPluginCtx`, and the baseline declares the members a plugin implements as methods
- **THEN** the check passes, including for `PluginDefinition`, `PluginRoute`, `definePlugin` and `PanelPluginDefinition`

#### Scenario: Unchanged package passes
- **WHEN** a pull request changes neither SDK nor `@abinest/contracts`
- **THEN** the check passes for both SDKs with empty accepted lists, including for `PluginHttpError`, `PLUGIN_CONTEXT_KEY`, `PanelSlotComponent` and `PluginCatalogKey`

#### Scenario: Changed helper type is not hidden
- **WHEN** a pull request changes the unexported `ComponentPropsOf` type so that `PanelSlotComponent` resolves differently
- **THEN** the check fails and names `PanelSlotComponent`

### Requirement: Input types are checked in the direction plugins use them
A type that a plugin passes to the host MUST be checked so that what an older plugin sends is still accepted. A new required field in such a type MUST fail the check once the baseline declares host functions as properties, which starts with the `0.3.0` baseline. The SDK declarations MUST use property signatures for functions the host provides and method signatures for members a plugin implements. Lint MUST reject a method signature in both SDKs unless the line carries an explicit exception.

#### Scenario: New required field in a route fails
- **WHEN** a pull request adds a required field to `PluginRoute` and the baseline is `0.3.0` or later
- **THEN** the check fails, because `PluginAppCtx` no longer accepts a route built for the baseline

#### Scenario: Method signature is rejected
- **WHEN** a pull request declares an SDK member as `register(route: PluginRoute): void` without a lint exception
- **THEN** lint fails for that SDK package

#### Scenario: Plugin written with method shorthand still compiles
- **WHEN** a plugin implements `PluginDefinition` as `{ start(app) { ... } }`
- **THEN** it compiles against the SDK without changes

### Requirement: Literal unions and constant tuples are compared by membership
An exported literal type, an exported union of literal types and an exported `as const` tuple MUST be compared by their members. Each member of the baseline MUST still exist. Members added since the baseline MUST pass.

#### Scenario: Added slot id passes
- **WHEN** a pull request adds a slot id to `PANEL_SLOT_IDS`
- **THEN** the check passes for `PANEL_SLOT_IDS` and for `PanelSlotId`, which is a single literal in the baseline

#### Scenario: Removed HTTP method fails
- **WHEN** a pull request removes `"PATCH"` from `PluginHttpMethod`
- **THEN** the check fails and names `PluginHttpMethod`

### Requirement: Accepted exports are exempt until the next release
Each SDK MUST commit an accepted list. Each entry holds an export name and a non-empty reason. The check MUST NOT fail for an export on the list, whatever the reason its comparison fails. An entry that names no export of the baseline, or has no reason, MUST fail the check. Regenerating the baseline MUST empty the list.

#### Scenario: Accepted export passes
- **WHEN** a nested union widening makes `PluginReqRoom` fail and the pull request lists `PluginReqRoom` with a reason
- **THEN** the check passes

#### Scenario: Entry without a reason fails
- **WHEN** the accepted list has an entry with an empty reason
- **THEN** the check fails and names the entry

#### Scenario: Release empties the list
- **WHEN** the baselines are regenerated for a release
- **THEN** both accepted lists are empty

### Requirement: Panel SDK peer dependencies are recorded
The panel SDK MUST commit a record of its `peerDependencies` next to its baseline. The check MUST fail when the package's `peerDependencies` differ from the record. The failure MUST name each added, removed or changed entry.

#### Scenario: Changed peer range fails
- **WHEN** a pull request changes the panel SDK's `vue` peer range without updating the record
- **THEN** the check fails and names `vue`

#### Scenario: Updated record passes
- **WHEN** a pull request changes the `vue` peer range and the record in the same commit
- **THEN** the peer dependency part of the check passes

### Requirement: A release replaces the baseline
Versioning a release MUST regenerate both SDK baselines and the peer dependency record from the declarations of the version being released, so that the release commit carries them.

#### Scenario: Version step updates baselines
- **WHEN** a maintainer runs `pnpm changeset:version` for `0.3.0`
- **THEN** both baselines hold the `0.3.0` declarations and the change is part of the version commit

### Requirement: Failures name the export and how to resolve it
A failing check MUST print each failing export with the compiler's reason. It MUST state that a pull request does not resolve a failure by regenerating the baseline.

#### Scenario: Failure message
- **WHEN** the check fails for `PluginReqCtx`
- **THEN** the output names `PluginReqCtx`, shows the missing or incompatible member, and points to the accepted list and the deprecation policy
