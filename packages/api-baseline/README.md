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
- `abinest-api-baseline check` fails when an export of the baseline is missing, when its current type is not assignable to the baseline type, when a field of an exported type is gone, or when `peerDependencies` changed.

Run `update` only when versioning a release. Regenerating the baseline in a pull request hides the break instead of resolving it.

## Accepted exports

`api-baseline/accepted.json` lists exports that the check skips until the next release:

```json
[{ "export": "PluginReqRoom", "reason": "RoomKind gained a member; plugins ignore unknown kinds." }]
```

An entry exempts the whole export, so it also hides later breaks in it. Keep entries few, and read each new one in review.

## Signature style

The check catches a new required field in an input type only when functions are declared in the right style:

- A function the host provides is a property: `register: (route: PluginRoute) => void`. A new required field in `PluginRoute` then fails the check.
- A member a plugin implements is a method: `start(app: PluginAppCtx): unknown`. A new field in `PluginAppCtx` then passes.

The SDKs enforce the first form with `@typescript-eslint/method-signature-style`. A member that a plugin implements disables the rule on its line. Lint cannot tell when a new one is written as a property by mistake, so check it in review.

## Not covered

The check does not notice a parameter removed from a function, or an optional field removed from an inline object type.

## License

Apache-2.0
