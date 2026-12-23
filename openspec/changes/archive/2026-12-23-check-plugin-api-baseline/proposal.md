# Proposal

## Why

No check stops a pull request from breaking the types that plugins compile against. The plugin API spans `@abinest/plugin-sdk-server`, `@abinest/plugin-sdk-panel` and the `@abinest/contracts` types they import. Today a breaking change is noticed only when a plugin fails. Epic #144 keeps plugins running across host releases. That promise needs a mechanical guard before #148 (removal through deprecation) and #154 (agent skill) can build on it. This change is issue #147.

## What Changes

- New published package `@abinest/api-baseline` with an `abinest-api-baseline` bin:
  - `update [--from <dir>]` snapshots a package's built declarations into `api-baseline/`. The snapshot includes the declarations of the package's `workspace:*` dependencies and its `peerDependencies`.
  - `check` generates type assertions for each export of the baseline, compiles them with TypeScript, and compares the recorded peer dependencies.
  - The tool reads everything from the package's own `package.json`, with no per-package configuration.
- Each SDK package gets:
  - `@abinest/api-baseline` as a devDependency;
  - `api:baseline` and `api:check` scripts;
  - a committed `api-baseline/` directory. The first baseline is taken from the `0.2.0` release. The panel SDK's directory also records its peer dependencies.
- The comparison rules:
  - The current type of each baseline export must be assignable to the baseline type. Functions, constants and classes are compared through `typeof`.
  - Exported literal types, unions of them, and `as const` tuples are compared by membership. Adding a member passes; removing one fails.
  - Every field of a baseline type must still exist, optional ones included. Assignability alone misses a removed optional field.
  - Generic type aliases and `unique symbol` constants whose declaration has not changed are shared between the two sides. TypeScript treats two copies of them as different types, so without this an unchanged panel SDK fails.
- A committed `api-baseline/accepted.json` per SDK lists exports exempt from the check until the next release, each with a reason. A release empties it.
- `changeset:version` regenerates both baselines. The release commit then carries the declarations of the released version.
- CI runs `api:check` on every pull request.
- Functions that the host provides to plugins use property signatures in the SDK types. Method parameters are bivariant in TypeScript, so a new required field in a type that a plugin passes to the host would pass the check. With property signatures the check catches it. This closes the "known limit" in #147, starting with the `0.3.0` baseline.
  - Members that a plugin implements (`start`, `stop`, `setup`, `handle`, `authorize`, `onActivate`) are method signatures. Otherwise every field added to `PluginAppCtx` or `PluginReqCtx` would fail the check.
  - ESLint's `@typescript-eslint/method-signature-style: property` keeps both SDKs in that form. The members a plugin implements carry an explicit exception.
  - Plugin code written with method shorthand still compiles.
- Issues #147, #148 and #154 are updated to match the final commands and rules before the pull request opens.

## Capabilities

### New Capabilities

- `plugin-api-baseline`: CI guard that compares the public type declarations and peer dependencies of the plugin SDKs with those of the last release. Covers what fails, what passes, the accepted list, and how a release replaces the baseline.

### Modified Capabilities

- `package-distribution`: the set of published shared packages now includes `@abinest/api-baseline`.

## Impact

- New package `packages/api-baseline` (TypeScript, built with `tsc`, depends on `typescript` and `zod`).
- `packages/plugin-sdk-server`, `packages/plugin-sdk-panel`:
  - `package.json` scripts and devDependencies;
  - new `api-baseline/` directories;
  - `src/types.ts` and `src/plugin-i18n.ts` change signature style;
  - ESLint config ignores `api-baseline/` and enforces the signature style.
- Host code in `apps/api` and `apps/panel` that implements the SDK types may surface type errors: stricter parameter variance now checks parameter types that were hidden before.
- `scripts/extract-changelog.mjs`, `turbo.json` (new `api:check` and `api:baseline` tasks), root `package.json` (`changeset:version`), `.prettierignore`, `.gitignore`, `RELEASING.md`, `.github/workflows/ci.yml`.
- Plugin authors: no source change. The published declarations change signature style: host functions become properties, and `handle` and `authorize` become methods.
- Out of scope: allowing removals of deprecated API (#148), the agent skill (#154), and plugin-visible surfaces outside type declarations.
