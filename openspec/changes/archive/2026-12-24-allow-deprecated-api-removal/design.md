# Design

## Context

See proposal.md for the motivation and specs/plugin-api-baseline/spec.md for the required behavior. These facts constrain the approach:

- **What the check knows today.** It compiles one assertion per export and maps compiler errors to export names. For a removed `users.search` it reports that `PluginAppCtx` is not assignable. It does not know that something was removed, or what. Most of the server API sits in inline types of `PluginAppCtx`.
- **Compiler errors cannot classify a difference.** TypeScript reports the first mismatch only, and "property is missing" also describes a new required field in a type that a plugin passes.
- **The floor.** `PLUGIN_MIN_SUPPORTED_VERSION` is exported by `@abinest/contracts/plugin-engines`. The panel SDK does not depend on contracts.
- **What carries a tag.** TypeScript attaches JSDoc to declarations only:

  | Shape | Tag read by TypeScript | Comment in the built `.d.ts` |
  | --- | --- | --- |
  | Field, method, function, type, export specifier | yes | kept |
  | Member of a literal union | no | kept |
  | Element of an `as const` array | no | dropped |
  | Field of an inferred Zod schema | no | dropped |

  Support for union members is an open suggestion, microsoft/TypeScript#65123.
- **Spike results.** A prototype ran against the real declarations of both SDKs:
  - Unchanged SDKs report no removals.
  - It found removals of a nested method, a field of an inline return or parameter type, a member behind `Omit` and a Zod-derived contract field.
  - After dropping the removed declarations from the baseline text, the existing comparison passed in each of these cases. A widened `PluginReqRoom.kind` next to a removal was still reported.
  - A tagged `"PATCH"` survived the build as a comment. Dropping it from the baseline union made its removal pass.
  - Removing a slot from the `PANEL_SLOT_IDS` tuple left five exports failing. With `PanelSlotId = keyof PanelSlotProps`, dropping the tagged field left none.

## Goals / Non-Goals

**Goals:**

- Removals and other type differences are found by separate steps, so that `accepted.json` needs no per-failure matching.
- The existing assertions stay the only comparison of types.

**Non-Goals:**

- Checking that the version of a tag is right. The tool cannot know which release introduced a replacement.
- Checking that the floor is not raised without a removal, or not lowered later.
- Literal unions written inline in a field, such as `scope?: "room"`. They are compared through assignability, as today, and an accepted entry can cover them.
- A parameter removed from a function. TypeScript accepts it, and review covers it.

## Decisions

### Flow

```mermaid
flowchart TD
  A["Load baseline and current declarations"] --> T["Validate @deprecated tags of the current declarations"]
  A --> B["Find removals: exports, members, union members"]
  B --> C{"@deprecated version in the baseline?"}
  C -- no --> R1["Failure: not deprecated"]
  C -- yes --> D{"floor >= version?"}
  D -- no --> R2["Failure: needs floor version"]
  D -- yes --> OK["Allowed"]
  B --> E["Drop every removed declaration from the baseline text, in memory"]
  E --> F["Share unchanged declarations and compile the assertions, as today"]
  F --> M["Failed membership assertion: removal, not deprecated"]
  F --> G["Other failures"]
  G --> H["Drop exports listed in accepted.json"]
  T --> I{"Anything left?"}
  R1 --> I
  R2 --> I
  M --> I
  H --> I
  I -- yes --> X["Print report, exit 1"]
  I -- no --> Y["exit 0"]
```

Every removal is dropped from the baseline, allowed or not. What the assertions then report is by construction something else than a removal, which is exactly what `accepted.json` may cover.

**Alternatives considered.**

- *Drop every deprecated item the floor allows, removed or not.* Simpler, but a deprecated function could then change its signature unnoticed. A required field that is deprecated and still present would fail the check.
- *Match declarations by their path in the source.* Moving an inline type to a named interface would count as a removal, and no accepted entry could clear it.

### Finding removed members

A new module walks the baseline type and the current type of each export side by side, through the public checker API:

- A property of the baseline type without a counterpart in the current type is a removal. Its symbol leads to the tag and to the declaration to drop.
- The walk continues into property types, into the parameters and return type of call signatures, and into the type arguments of generic references such as `Promise<...>` and arrays. It ignores `null` and `undefined`.
- When the current type is a union, a property counts as present if any of its members has it.
- It stops at identical types, at pairs it has already visited, and at a type that is itself an export, when the current side refers to the same export. That export has its own walk, so each removal is reported where it is declared. If the current side refers to another type, the walk continues.
- It does not enter literal tuples, which are compared by membership.
- It skips properties keyed by a `unique symbol`. Two declaration copies never share such a key, and the assertions already cover a changed brand.

The walk replaces the `keyof` assertion, which existed only to notice a removed optional field.

A generic reference is recognized by its `Reference` object flag, not by the presence of a `target`. Mapped types such as those of `z.infer` also have a `target`, and the first prototype skipped them for that reason.

### Union members

For an exported type alias that is written as a union of literals, the tool compares the members with those of the current type. The tag of a member is the `@deprecated` comment between the end of the previous member and the member itself. This finds the comment both before and after the `|`; Prettier and the declaration emit place it differently.

A removed member that is written in the union is dropped from the baseline text. Types that refer to the union, such as `PluginRoute`, narrow with it.

Derived literal types, such as `PluginHttpErrorStatus`, have no written members. They follow the type they derive from. If a membership assertion still fails after the drop, the check reports a removal that is not deprecated. The README says to write the union out before deprecating one of its members.

**Alternatives considered.** Three other shapes give a member a real declaration: `keyof` of an interface, an `as const` object and an enum. An enum rejects the plain strings that plugins use today. An `as const` object adds a runtime value to the SDK that has to stay compatible. `keyof` works without code in the tool, but needs an extra exported interface per union. None of them warns a plugin author who writes the plain string, so they gain nothing over the comment.

### Slot ids

```ts
export interface PanelSlotProps {
  "room.header.actions": { ... };
}
export type PanelSlotId = keyof PanelSlotProps;
export const PANEL_SLOT_IDS: readonly PanelSlotId[] = ["room.header.actions"];
```

Each slot already has its own props type, so the interface is the natural source. The array type no longer proves that the list is complete. A test in the panel SDK compares the list with a `Record<PanelSlotId, true>`, which does not compile when a slot is missing.

### Reading the floor

`@abinest/api-baseline` depends on `@abinest/contracts` and `semver`. The command imports `PLUGIN_MIN_SUPPORTED_VERSION` and passes it to `checkBaseline` as an argument, so tests can set it. Turbo already builds contracts before `api:check`, through `^build`, and a changed floor changes the task's hash.

**Alternatives considered.** A `--floor` option in the SDK scripts would duplicate the constant. Reading it from the SDK's own dependencies does not work for the panel SDK.

### Validating tags

The tool visits the declaration files of the SDK and of its workspace dependencies that the program loads. It checks each `@deprecated` JSDoc tag and each such comment above a member of a literal union. The text after the tag must match `X.Y.Z` followed by whitespace or the end. A baseline tag without a valid version counts as no tag.

Contracts declarations are included because an invalid tag there would reach the next baseline and make the item impossible to remove.

### Report

```
@abinest/plugin-sdk-server does not match its last release.

Removed:
  PluginAppCtx.users.search: not deprecated in the last release
  PluginAppCtx.embeds.publish: deprecated since 0.4.0, but the minimum supported version is 0.2.0

Changed:
  PluginReqRoom
    Type 'current.PluginReqRoom' does not satisfy the constraint 'baseline.PluginReqRoom'.

Restore an item that was not deprecated, or deprecate it now and remove it in a later release.
Raise PLUGIN_MIN_SUPPORTED_VERSION in @abinest/contracts to at least 0.4.0 to remove the others.
...
```

The guidance prints only the lines that apply. The existing sentences about `accepted.json`, peer dependencies and `api:baseline` stay, limited to the sections they concern.

## Risks / Trade-offs

- **Contract fields inferred from Zod cannot be tagged.** `PluginUser.email` cannot be removed until its schema is annotated with a named shape, as `pluginEnginesSchema` is. The same field also appears in `PluginMember` and in both page types, and each copy needs the tag. → Fails on the safe side. The README explains it.
- **The walk reports a removal that is only a restructuring.** No accepted entry can clear it. → The walk compares resolved types, so moving or renaming a helper type is not a removal. A field that turns from an object into a primitive is reported as removed inner fields, which is what a plugin sees.
- **Editors do not warn about a deprecated union member.** #150 will not either, since it relies on TypeScript's tags. → A changeset announces such a deprecation. If TypeScript implements #65123, the same comments may start to work in editors.
- **An accepted entry still covers harmful changes**, such as a field that may now be null or a new required parameter. → Unchanged from #147. The README says so, and review reads each entry.
- **A dropped declaration may be shared by two baseline types**, for example through `Omit`. Both lose the member, and a difference in the second type could go unnoticed. → Accepted. The member is gone from the type that declares it, and that removal is reported.
- **Consumers of `PANEL_SLOT_IDS` see an array instead of a tuple.** → The panel only searches and iterates it. The changeset mentions it.

## Migration Plan

1. Land the tool changes. `api:check` must pass for both SDKs with empty accepted lists.
2. Change the slot id types. `api:check` must still pass against the `0.2.0` baseline.
3. Nothing is deprecated in the `0.2.0` baseline, so the first removal can happen after the release that tags it.

Rollback: revert the change. The committed baselines and the floor are not touched.
