# @abinest/api-baseline

The `abinest-api-baseline` command compares the public type declarations of a package with those of its last release. The abinest plugin SDKs use it to catch changes that would break existing plugins.

## Install

```sh
pnpm add -D @abinest/api-baseline
```

The `@abinest` scope is served by GitHub Packages and needs a token. See [Packages](https://abinest.dev/reference/packages).

## Commands

Run both commands in the directory of a built package. They read everything they need from its `package.json`.

- `abinest-api-baseline update [--from <package dir>]` replaces `api-baseline/` with the declarations in `dist/`, the declarations of the package's `workspace:*` dependencies and its `peerDependencies`. It empties `accepted.json`. With `--from`, it reads another checkout of the same package.
- `abinest-api-baseline check` fails when:
  - an export, a field, a method or a member of an exported literal union is gone and the deprecation policy does not allow its removal;
  - the current type of an export is not assignable to its baseline type;
  - a `@deprecated` tag does not start with a version;
  - `peerDependencies` changed.

Run `update` only when versioning a release. Regenerating the baseline in a pull request hides the break instead of resolving it.

## Deprecating and removing an item

An item can be removed when the baseline marks it as deprecated and the minimum supported version, `PLUGIN_MIN_SUPPORTED_VERSION` in `@abinest/contracts`, has reached the version in its tag.

1. Tag the item with the release that introduced its replacement. If there is no replacement, name the release that deprecates the item.

   ```ts
   /** @deprecated 0.4.0 Use `find`. */
   search: (query: string) => Promise<User[]>;
   ```

   If the item is a function that the host provides in a plugin context, also call `warnDeprecated` first in its implementation, with the text of the tag. The API log or the browser console then names each plugin that calls the function.

   ```ts
   search: (query) => {
     warnDeprecated(host, "users.search", "0.4.0 Use `find`.");
     return host.searchUsers(query);
   },
   ```

   The server context uses `apps/api/src/plugins/worker/warn-deprecated.ts`. The panel context uses `apps/panel/src/lib/plugin-deprecation.ts`, which takes the plugin id in place of `host`. The check does not notice a missing call.

2. Publish a release, so that the baseline contains the tag.
3. Remove the item in a later release. The pull request that removes it also raises `PLUGIN_MIN_SUPPORTED_VERSION` to at least the version in the tag. The check names the version it needs, but never changes it.

The text of every `@deprecated` tag must start with a full version such as `0.4.0`. This also applies to the workspace dependencies whose types the package uses.

Put the tag on the declaration or on its name in an export list. A comment above a whole `export { ... }` statement deprecates nothing. When a function has overloads, tag each of them. A tag on an object does not allow the removal of a single member while the object stays.

### Members of a literal union

Put the comment directly above the member:

```ts
export type HttpMethod =
  | "GET"
  | "PUT"
  /** @deprecated 0.4.0 Use PUT. */
  | "PATCH";
```

A comment at the end of the previous member's line does not count. TypeScript does not treat the comment as a tag, so editors show no warning to plugin authors. Announce the deprecation in a changeset.

### Items that cannot carry a tag yet

- **Members of a derived union**, such as `(typeof IDS)[number]`. Write the union out before you deprecate a member. If the union comes from an exported `as const` array, also give the array the type `readonly Id[]`, because its elements cannot carry a tag.
- **Fields of a type inferred from a Zod schema.** The build drops their comments. Annotate the schema with a named shape first, as `pluginEnginesSchema` in `@abinest/contracts` does. If several schemas repeat the field, tag each copy.

Both take effect with the next release, like any other tag.

## Accepted exports

`api-baseline/accepted.json` lists exports whose type may differ from the baseline until the next release:

```json
[{ "export": "PluginReqRoom", "reason": "RoomKind gained a member; plugins ignore unknown kinds." }]
```

An entry covers every type difference of its export, such as a widened union, a field that may now be null or a new required parameter. It therefore also hides later breaks of that kind. Keep entries few, and read each new one in review.

An entry never covers a removal or a `@deprecated` tag without a version.

## Signature style

The check catches a new required field in an input type only when functions are declared in the right style:

- A function the host provides is a property: `register: (route: PluginRoute) => void`. A new required field in `PluginRoute` then fails the check.
- A member a plugin implements is a method: `start(app: PluginAppCtx): unknown`. A new field in `PluginAppCtx` then passes.

The SDKs enforce the first form with `@typescript-eslint/method-signature-style`. A member that a plugin implements disables the rule on its line. Lint cannot tell when a new one is written as a property by mistake, so check it in review.

## Not covered

The check does not notice:

- a parameter removed from a function;
- an optional field that is gone because a library type was replaced with another type;
- a member removed from a literal union that is written inline in a field the host passes to a plugin;
- a changed type that the baseline declares through a removed member, such as `Ctx["search"]`, once the removal is allowed.

Two cases count as type differences instead of removals, so an accepted entry can cover them:

- a member removed from a literal union that is written inline in a field a plugin passes to the host, such as `scope?: "room" | "embed"`;
- a removed required field that another type still names in the baseline, such as `Pick<Ctx, "id" | "search">`. The check fails even when the removal is allowed.

## License

Apache-2.0
