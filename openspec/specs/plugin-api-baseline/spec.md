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
CI MUST run the baseline check for both SDKs on every pull request. The check MUST fail when an export of the baseline is missing, when the current type of an export is not assignable to its baseline type, or when a field of an exported baseline type is gone without an allowed removal. Optional fields and inline object types count. Functions, constants and classes MUST be compared by the type of their value. An SDK whose declarations equal its baseline MUST pass without accepted entries.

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

#### Scenario: Removed field of an inline parameter type fails
- **WHEN** a pull request removes `ref` from the object that `embeds.create` of `PluginAppCtx` takes
- **THEN** the check fails and names `PluginAppCtx`

#### Scenario: Inline object type moved to a named type passes
- **WHEN** a pull request moves the inline type of `routes` in `PluginAppCtx` to a named interface with the same members
- **THEN** the check passes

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
An exported literal type, an exported union of literal types and an exported `as const` tuple MUST be compared by their members. Each member of the baseline MUST still exist, unless the deprecation policy allows its removal. Members added since the baseline MUST pass.

#### Scenario: Added slot id passes
- **WHEN** a pull request adds a slot id to `PanelSlotProps` and `PANEL_SLOT_IDS`
- **THEN** the check passes for `PANEL_SLOT_IDS` and for `PanelSlotId`, which is a single literal in the baseline

#### Scenario: Removed HTTP method fails
- **WHEN** a pull request removes `"PATCH"` from `PluginHttpMethod`, which is not marked as deprecated in the baseline
- **THEN** the check fails and names `PluginHttpMethod`

### Requirement: Accepted exports are exempt until the next release
Each SDK MUST commit an accepted list. Each entry holds an export name and a non-empty reason. The check MUST NOT fail for a type difference of an export on the list, except a removal. The removal of an export, of a field or method, or of a member of an exported literal union MUST fail even when the list names the export. An entry that names no export of the baseline, or has no reason, MUST fail the check. Regenerating the baseline MUST empty the list.

#### Scenario: Accepted export passes
- **WHEN** a nested union widening makes `PluginReqRoom` fail and the pull request lists `PluginReqRoom` with a reason
- **THEN** the check passes

#### Scenario: Accepted entry does not cover a removed export
- **WHEN** a pull request removes `escapeMessageText` and lists it with a reason
- **THEN** the check fails and names `escapeMessageText`

#### Scenario: Accepted entry does not cover a removed method
- **WHEN** a pull request removes `users.search` from `PluginAppCtx` and lists `PluginAppCtx` with a reason
- **THEN** the check fails and names `users.search` of `PluginAppCtx`

#### Scenario: Accepted entry does not cover a removed union member
- **WHEN** a pull request removes `"PATCH"` from `PluginHttpMethod` and lists `PluginHttpMethod` with a reason
- **THEN** the check fails and names `PluginHttpMethod`

#### Scenario: Entry covers the other differences next to a removal
- **WHEN** an export on the list has both a removed field and a field that may now be null
- **THEN** the check fails and reports only the removed field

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
A failing check MUST print each failing export with the compiler's reason. It MUST list removals separately, each with its path inside the export and whether it lacks a deprecation or a high enough floor. It MUST state that a pull request does not resolve a failure by regenerating the baseline, and that an accepted entry does not resolve a removal.

#### Scenario: Failure message
- **WHEN** the check fails for `PluginReqCtx` because a field changed its type
- **THEN** the output names `PluginReqCtx`, shows the incompatible member, and points to the accepted list

#### Scenario: Removal message
- **WHEN** the check fails because `users.search` was removed from `PluginAppCtx` without a deprecation
- **THEN** the output names `users.search` of `PluginAppCtx`, says it was not deprecated in the last release, and points to the deprecation policy instead of the accepted list

### Requirement: Deprecated API can be removed once the floor allows it
The check MUST pass the removal of an export, a field, a method or a member of an exported literal union when the item is marked `@deprecated <version>` in the baseline and the minimum supported version is at least `<version>`. No accepted entry is needed. The mark MUST be on the removed item itself or on a removed item that contains it. The check MUST NOT change the baseline files.

#### Scenario: Removal with the floor raised passes
- **WHEN** the baseline marks `users.search` of `PluginAppCtx` as `@deprecated 0.4.0`, and a pull request removes it and sets the minimum supported version to `0.4.0`
- **THEN** the check passes with an empty accepted list

#### Scenario: Removal of an undeprecated item fails
- **WHEN** a pull request removes an item that the baseline does not mark as deprecated and raises the minimum supported version
- **THEN** the check fails and names the item

#### Scenario: Deprecation and removal in one release fails
- **WHEN** an item is marked as deprecated after the last release and removed before the next one
- **THEN** the check fails, because the baseline does not mark it

#### Scenario: Member of a deprecated object
- **WHEN** the baseline marks `users` of `PluginAppCtx` as deprecated but not its member `search`, and a pull request removes only `search`
- **THEN** the check fails and names `users.search`

#### Scenario: Deprecated item that changes instead of going away
- **WHEN** the minimum supported version allows the removal of a deprecated function and a pull request adds a required parameter to it
- **THEN** the check fails and names the export that holds the function

#### Scenario: Field of a contract type
- **WHEN** the baseline marks a field of the contract type behind an SDK export as deprecated, and a pull request removes it with the minimum supported version raised
- **THEN** the check passes, including for the other exports that contain that type

### Requirement: Required minimum supported version is named
When a removed item is deprecated in the baseline but the minimum supported version is lower than its version, the check MUST fail and name the item and the version it needs. When several removals need different versions, the check MUST name the highest. The check MUST NOT change the minimum supported version.

#### Scenario: Floor too low
- **WHEN** the baseline marks `users.search` as `@deprecated 0.4.0` and a pull request removes it while the minimum supported version is `0.2.0`
- **THEN** the check fails, names `users.search`, and says the minimum supported version must be at least `0.4.0`

#### Scenario: Several removals
- **WHEN** a pull request removes one item deprecated since `0.4.0` and one since `0.5.0` while the minimum supported version is `0.2.0`
- **THEN** the check says the minimum supported version must be at least `0.5.0`

### Requirement: Union members are deprecated by a comment above the member
The check MUST read a `@deprecated <version>` comment placed directly above a member of an exported literal union as the deprecation of that member. The comment applies to that member only.

#### Scenario: Deprecated union member removed
- **WHEN** the baseline has `/** @deprecated 0.4.0 Use PUT. */` above `"PATCH"` in `PluginHttpMethod`, and a pull request removes `"PATCH"` and sets the minimum supported version to `0.4.0`
- **THEN** the check passes, including for `PluginRoute` and `PluginAppCtx`

#### Scenario: Neighbouring member removed
- **WHEN** the baseline has that comment above `"PATCH"` only, and a pull request removes `"DELETE"`
- **THEN** the check fails and names `PluginHttpMethod`

### Requirement: Slots are deprecated through their slot props
The slot ids of the panel SDK MUST be the keys of `PanelSlotProps`, so that marking a slot's field as deprecated marks the slot. The exported list of slot ids MUST hold every key of `PanelSlotProps`.

#### Scenario: Deprecated slot removed
- **WHEN** the baseline marks the field of a slot in `PanelSlotProps` as `@deprecated 0.4.0`, and a pull request removes the slot and sets the minimum supported version to `0.4.0`
- **THEN** the check passes for every panel SDK export with an empty accepted list

#### Scenario: Slot missing from the list
- **WHEN** a pull request adds a slot to `PanelSlotProps` but not to `PANEL_SLOT_IDS`
- **THEN** the panel SDK's tests or type check fail

### Requirement: Deprecation tags carry a version
The check MUST fail when a `@deprecated` tag, or a `@deprecated` comment above a member of a literal union, does not start with a `major.minor.patch` version. This covers the current declarations of the SDK and the workspace declarations it loads. The failure MUST name the file and line. An accepted entry MUST NOT cover it.

#### Scenario: Tag without a version
- **WHEN** a pull request adds `/** @deprecated Use fooTo. */` to an SDK function
- **THEN** the check fails and names the file and line of the tag

#### Scenario: Incomplete version
- **WHEN** a pull request adds `/** @deprecated 0.4 Use fooTo. */` to an SDK function
- **THEN** the check fails

#### Scenario: Tag in a contract declaration
- **WHEN** a pull request adds a `@deprecated` tag without a version to a contracts declaration that the server SDK loads
- **THEN** the check fails for the server SDK

#### Scenario: Valid tag
- **WHEN** a pull request adds `/** @deprecated 0.4.0 Use fooTo. */` to an SDK function
- **THEN** the check passes
