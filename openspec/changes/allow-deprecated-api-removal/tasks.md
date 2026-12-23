# Tasks

## 1. Branch

- [x] 1.1 Create git branch `feat/allow-deprecated-api-removal` from the latest `origin/main` and verify `git status` shows it checked out with only this change's artifacts added

## 2. Floor input

- [ ] 2.1 In `packages/api-baseline`:
  - add `@abinest/contracts` (`workspace:*`) and `semver` (`catalog:`) as dependencies and `@types/semver` (`catalog:`) as a devDependency, with pnpm;
  - pass the minimum supported version to `checkBaseline` as an argument. The command reads it from `PLUGIN_MIN_SUPPORTED_VERSION` in `@abinest/contracts/plugin-engines`;
  - let the test fixtures set it.

  Verify that the existing tests pass and that `pnpm exec turbo run api:check --filter="@abinest/plugin-sdk-*" --dry` lists the contracts build before both checks.

## 3. Removals

- [ ] 3.1 Add the module that walks the baseline and current type of each export and returns the removed exports, fields and methods, each with its path, its symbol and its `@deprecated` version, as in the design section "Finding removed members". Verify with fixture tests that it:
  - finds a removed nested method, a field of an inline return type and of an inline parameter type, a member behind `Omit`, and a field of an object inferred through a mapped type;
  - reports a removal once, at the export that declares it, and still finds it when the current side refers to a different type than the baseline's export;
  - reports nothing for an unchanged package, a `unique symbol` brand, a recursive type, an inline type moved to a named interface, or a type that became a union in which one member has the field;
  - reads the tag from the declaration and from an export specifier.
- [ ] 3.2 Drop every removed declaration from the baseline text in memory before the assertions are built, and remove the `keyof` assertion that the walk replaces. Verify with fixture tests that:
  - the existing comparison tests still name the same exports;
  - a widened field next to a removed one is still reported as a type difference;
  - the files in `api-baseline/` are unchanged after a check.
- [ ] 3.3 Read `@deprecated` comments above the members of exported literal unions, and treat a missing member like any other removal, as in the design section "Union members". A membership assertion that still fails counts as a removal that is not deprecated. Verify with fixture tests for:
  - a comment before and after the `|`, and a comment over several lines;
  - a removed neighbour of a deprecated member;
  - a type that uses the narrowed union in a field;
  - a derived literal type and an `as const` tuple.
- [ ] 3.4 Apply the floor rule: a removal passes when its version is at most the minimum supported version, and otherwise fails with the reason "not deprecated" or with the version it needs. Verify with a fixture test for each scenario of the requirements "Deprecated API can be removed once the floor allows it", "Required minimum supported version is named" and "Union members are deprecated by a comment above the member".

## 4. Accepted list, tags and report

- [ ] 4.1 Limit `accepted.json` to type differences, so an entry never covers a removal. Verify with a fixture test for each scenario of the requirement "Accepted exports are exempt until the next release".
- [ ] 4.2 Fail on a `@deprecated` tag, or such a comment above a union member, that does not start with an `X.Y.Z` version. Check the current declarations of the package and of the workspace dependencies it loads, and name the file and line. Verify with a fixture test for each scenario of the requirement "Deprecation tags carry a version", and with one that shows an accepted entry does not cover the failure.
- [ ] 4.3 Rewrite the report as in the design: removals and changes in separate sections, and only the guidance that applies. Verify with exact-output tests for a removal without a deprecation, a removal with a floor that is too low, a type change, and all of them together.
- [ ] 4.4 Update `packages/api-baseline/README.md`:
  - how to deprecate and remove an item, that the pull request that removes it raises the floor, and which version to name when there is no replacement (the release that deprecates it);
  - the comment form for union members, and that editors do not show it, so a changeset has to announce it;
  - that a derived union has to be written out, and that a field of an inferred Zod schema needs a named shape, before a member can be deprecated;
  - what `accepted.json` still covers, and that it never covers a removal;
  - "Not covered": remove the optional field of an inline type, and add literal unions written inline in a field.

  Add to `RELEASING.md` that a removal of plugin API raises `PLUGIN_MIN_SUPPORTED_VERSION` in the same pull request. Verify `pnpm format:check` passes.
- [ ] 4.5 Verify `pnpm exec turbo run lint typecheck test --filter @abinest/api-baseline` passes, and that `api:check` passes for both unchanged SDKs with empty accepted lists.

## 5. Slot ids

- [ ] 5.1 In `packages/plugin-sdk-panel/src/types.ts`, derive `PanelSlotId` from `keyof PanelSlotProps` and type `PANEL_SLOT_IDS` as `readonly PanelSlotId[]`. Replace the slot id test with one that compares the list with a `Record<PanelSlotId, true>`. Verify that:
  - `api:check` passes for the panel SDK against the `0.2.0` baseline with an empty accepted list;
  - a slot added to `PanelSlotProps` only makes the type check of the test fail;
  - `pnpm exec turbo run lint typecheck test --filter @abinest/plugin-sdk-panel --filter @abinest/panel` passes.

## 6. Integration checks

- [ ] 6.1 Run `pnpm exec turbo run lint`, `pnpm typecheck`, `pnpm exec turbo run test`, `pnpm exec turbo run build`, `pnpm exec turbo run api:check --filter="@abinest/plugin-sdk-*"` and `pnpm format:check`. Verify all pass.
- [ ] 6.2 Check the acceptance criteria of #148 with the real SDKs in a scratch copy of the repository. In the copy, tag `users.search` of `PluginAppCtx`, `"PATCH"` of `PluginHttpMethod` and a second slot with `@deprecated 0.4.0`, regenerate the baselines, and then remove the three. Verify that:
  - with the floor at `0.2.0`, the check fails and names `0.4.0`, also with accepted entries for the exports;
  - with the floor at `0.4.0`, both SDKs pass with empty accepted lists;
  - removing an item without a tag fails with the floor at `0.4.0`.

  Discard the copy and verify `git status` shows no change to the baselines or the floor.

## 7. Issues and documentation

- [ ] 7.1 Draft and show the user the updated body of #148:
  - removals are found separately and dropped from the baseline in memory, allowed or not;
  - members of exported literal unions, the comment form, and slots through `PanelSlotProps`;
  - the pull request that removes an item raises the floor.

  Edit the issue only after the user approves.
- [ ] 7.2 Draft and show the user the updated body of #154:
  - `api:check` now notices an optional field removed from an inline object type;
  - an accepted entry never covers a removal, but still hides later type differences in its export;
  - the skill covers how to deprecate a union member, a slot and a Zod-derived contract field, and who raises the floor.

  Edit the issue only after the user approves.
- [ ] 7.3 Run the `check-docs-impact` skill on the final diff, against the `next` branch of `abinest/docs`. No existing page describes the baseline rules or the slot id exports, so no page is expected to change. Draft a comment for abinest/docs#32, which adds the compatibility page: a deprecated value of a literal union, such as an HTTP method, shows no warning in the editor, so plugin developers find it in the release notes. Post it only after the user approves. Verify the pull request description links abinest/docs#32.

## 8. Changeset

- [ ] 8.1 Add a changeset in `.changeset/` for `@abinest/api-baseline` and `@abinest/plugin-sdk-panel`. It covers the rule for removing deprecated API, the narrower `accepted.json`, the required version in `@deprecated` tags, and the array type of `PANEL_SLOT_IDS`. Verify `pnpm changeset status` lists it.

## 9. Pull request

- [ ] 9.1 Commit the remaining work, push the branch, and open a pull request against `main`. Write the title and description in English
