# Design

## Context

See proposal.md for the motivation and specs/plugin-api-baseline/spec.md for the required behavior. These facts constrain the approach:

- **SDK shape.** Both SDKs build with `tsc` into `dist/` and expose one entry, `types: ./dist/index.d.ts`.
  - The server SDK is CommonJS. It imports `@abinest/contracts` (`workspace:*`).
  - The panel SDK is ESM. It imports only `vue`, and declares `vue` and `naive-ui` as peer dependencies.
- **What the first baseline holds.** The SDK sources have not changed since `0.2.0`. Since then `@abinest/contracts` changed only in `plugins/engines.ts` and `plugins/manifest.schema.ts`, which no SDK type reaches.
- **Size of the contracts copy.** The contracts entry `dist/index.d.ts` re-exports every module. The contracts declarations an SDK imports are therefore the whole contracts declaration tree: 55 files, about 160 KB.
- **Module resolution.** pnpm runs strict (`shamefully-hoist=false`), so `zod` and `vue` resolve only from packages that depend on them, not from the repository root.
- **Release flow.**
  - `pnpm changeset:version` creates the version commit.
  - `scripts/release.mjs` tags `HEAD` and pushes the tag.
  - `release.yml` publishes every `packages/*` package.
  - `scripts/check-release-versions.mjs` rejects a `private` package under `packages/`.
- **Bin links.** pnpm links a workspace package's `bin` at install time and skips it when the target file does not exist. A `bin` in `dist/` is therefore missing after a clean install, even once the package is built.
- **Spike results.** A prototype of the comparison ran against the real declarations of both SDKs. These facts shape the design:
  - `declare const X: unique symbol` creates a distinct type in each declaration copy. An unchanged `PluginHttpError` (through `BRAND`) and `PLUGIN_CONTEXT_KEY` are not assignable to their baseline.
  - Two copies of an unresolved conditional type are not assignable to each other. `ComponentPropsOf` and `PluginCatalogKey` make 15 exports of an unchanged panel SDK fail, `PanelPluginCtx` and `definePanelPlugin` among them.
  - A tuple, literal type or literal union that gains a member is not assignable to its baseline.
  - Assignability does not notice a removed optional field.
  - `checker.typeToString` prints `import("...")` paths that do not resolve under `NodeNext`.
  - Parameters of method signatures are compared bivariantly, so the check misses a new required field in a type passed to `register(route)`. Parameters of property signatures are compared contravariantly, so the check catches it. The signature style of the assertion's target decides, which is the baseline for host functions.
  - A property signature on a member that a plugin implements has the opposite effect: a new field in `PluginAppCtx` makes `PluginDefinition`, `definePlugin` and `parsePluginDefinition` fail.

## Goals / Non-Goals

**Goals:**

- One tool, `@abinest/api-baseline`, that knows nothing about the SDKs. It reads all input from the package it runs in.
- Comparison through the TypeScript compiler only. No API report, no hand-kept list of checks.
- A check result that names each failing export with the compiler's reason.

**Non-Goals:**

- Allowing deprecated removals (#148). The check builds the baseline program in memory, so #148 can later drop deprecated declarations from it before comparing, without changing the files on disk.
- Packages with more than one entry point. The tool fails if `exports` declares a second typed subpath.
- Parameters removed from a function, and optional fields removed from an inline object type. TypeScript accepts both and the field check covers only exported types. Review and #154's skill cover them.
- Surfaces outside type declarations: realtime event names, `window.__ABINEST__`, HTTP behavior and permission rules.

## Decisions

### Flow

```mermaid
flowchart TD
  subgraph update["abinest-api-baseline update [--from pkgDir]"]
    U1["Read package.json: types, dependencies, peerDependencies"] --> U2["Copy dist/**/*.d.ts to api-baseline/types/"]
    U1 --> U3["For each workspace:* dependency: copy its *.d.ts to api-baseline/deps/&lt;name&gt;/"]
    U2 --> U4["Rewrite @abinest/* specifiers in types/ to relative paths into deps/"]
    U3 --> U4
    U1 --> U5["Write peer-dependencies.json when peerDependencies exist"]
    U4 --> U6["Write accepted.json as []"]
    U5 --> U6
  end

  subgraph check["abinest-api-baseline check"]
    C0["Share unchanged self-contained declarations in memory"] --> C1["Load baseline and current index.d.ts in a TS program"]
    C1 --> C2["List exports and classify each"]
    C2 --> C3["Generate .api-check/check.ts: assertions per export"]
    C3 --> C4["Compile with the package's tsconfig.json, skipLibCheck, noEmit"]
    C4 --> C5["Map diagnostics by line to exports"]
    C5 --> C6["Drop exports listed in accepted.json"]
    C1 --> C7["Compare peerDependencies with peer-dependencies.json"]
    C6 --> C8{"Any failure?"}
    C7 --> C8
    C8 -- yes --> C9["Print export, reason and guidance; exit 1"]
    C8 -- no --> C10["exit 0"]
  end

  CV["pnpm changeset:version"] --> TB["turbo run api:baseline"] --> update
  PR["CI build job"] --> TC["turbo run api:check"] --> check
```

### Baseline layout inside each SDK

```
api-baseline/
  types/                     copy of dist/**/*.d.ts, without .map files and sourceMappingURL lines
  deps/@abinest/contracts/   copy of the dependency's dist/**/*.d.ts (server SDK only)
  peer-dependencies.json     panel SDK only
  accepted.json              [] or [{ "export": "...", "reason": "..." }]
```

**Why inside each SDK, not one root directory.** From inside the package directory, `zod`, `vue` and `naive-ui` resolve through the package's own `node_modules`. A root directory would need hand-written `paths` mappings. `dayjs` and `markdown-it`, which the contracts declarations import, still do not resolve from the server SDK. With `skipLibCheck` they become `any`. No SDK type reaches them.

**Rewriting the specifiers.** `update` parses each copied declaration file with the TypeScript parser. It rewrites the module specifier of import declarations, export declarations and `import("...")` type nodes that name a copied workspace dependency into a relative path. Typed subpaths of a dependency, such as `@abinest/contracts/plugin-engines`, are rewritten too. Workspace dependencies of a dependency are also copied. Parsing avoids regex edge cases. Without the rewrite, the baseline's `@abinest/contracts` would resolve to the current contracts package and changes there would go unseen.

**`--from <pkgDir>`.** `update` reads `dist/`, `package.json` and the dependency declarations (through `node_modules/<name>`) from another checkout's package directory instead of its own. That covers the one-time `0.2.0` baseline without teaching the tool about git worktrees, installs or builds.

### Sharing unchanged declarations

Before comparing, the tool matches each file in `api-baseline/types/` with the file at the same path in `dist/`. A declaration is shared when all of these hold:

- it is a generic type alias or a `unique symbol` constant;
- its text is the same on both sides, apart from `export`;
- it is self-contained: it refers only to itself, its own type parameters and global types.

In the baseline's in-memory text, the tool replaces a shared declaration with an import of the current one. It adds `export` to the current in-memory declaration when needed. A compiler host serves both texts; no file on disk changes.

Today this shares `BRAND`, `PLUGIN_CONTEXT_KEY`, `ComponentPropsOf` and `PluginCatalogKey`. With it, both unchanged SDKs pass against `0.2.0` with empty accepted lists, and `PluginHttpError` needs no change. A shared declaration is identical by definition, so sharing hides no difference. Once its text changes it is no longer shared, and the exports that use it fail.

**Alternatives considered.** Removing the brand from the `PluginHttpError` declaration and typing `PLUGIN_CONTEXT_KEY` as `symbol` would handle the symbols only, and each would need accepted entries for the first release. The conditional types would still fail.

### Assertions per export

The generated file imports the current package through the relative path of its `types` entry and the baseline through `api-baseline/types/index.d.ts`. Each assertion sits on its own line, so a diagnostic maps back to one export.

```ts
type Assert<Current extends Baseline, Baseline> = true;
```

| Export kind | Assertion |
| --- | --- |
| Interface or type alias, no type parameters | `Assert<Cur.X, Base.X>` |
| Generic interface or type alias | A wrapper type with the baseline's type parameters and constraints, applying `Assert` to both instantiations |
| Type alias whose type is a literal or a union of literals | `Assert<Base.X, Cur.X>` (membership) |
| Function or constant | `Assert<typeof Cur.X, typeof Base.X>` |
| Constant whose type is a readonly tuple of literals | `Assert<(typeof Base.X)[number], (typeof Cur.X)[number]>` |
| Class | Both `typeof` (constructor and statics) and the instance type |
| Interface, class instance, or type alias of an object or intersection type | In addition to the row above that applies: `Assert<keyof Base.X, keyof Cur.X>`, so a removed optional field fails |
| Missing in current | A synthetic failure "export removed". The tool detects this from the export lists and does not leave it to the compiler. |

**Why generate assertions rather than compare in the compiler API.** `checker.isTypeAssignableTo` is internal or unstable across TypeScript versions. A generated file is plain TypeScript that a person can open to debug a failure. Compiled with plain `tsc`, it also reports the exports that rely on shared declarations, because sharing happens in memory only. The tool still compiles it through the compiler API so it can map diagnostics without parsing `tsc` output.

**Generic constraints.** The tool copies the constraint's source text. It prefixes names that the baseline exports with `Base.` and turns names imported from a package into `import("<package>").Name`. If a constraint names anything else, such as an unexported local type, the export fails with a tool error; it is never skipped silently. The panel SDK has seven generic type exports, and the tests cover all of them. The generic function `usePluginI18n` is compared through `typeof` like any other function.

**Why the package's own `tsconfig.json`.** The comparison then uses the same `module`, `moduleResolution` and `strict` settings that compile the package. `strictFunctionTypes` must be on; the tool fails if it is off.

### Input the tool rejects

The tool stops with an error, rather than passing without a real comparison, when:

- a module that the SDK or its baseline imports does not resolve. Its types would become `any`, which passes every assertion. This does not apply inside `deps/`, where `dayjs` and `markdown-it` are known not to resolve;
- an export is a namespace. Neither SDK has one.

Enums are compared strictly: an added member fails too, because TypeScript relates two enum declarations only when every member matches. Neither SDK exports an enum.

### Signature style in the SDKs

Who implements a member decides its style. This covers interfaces and object types in type aliases, such as `PanelComposerActivation` and `PanelPluginRuntimeCtx`.

| Member | Style | Why |
| --- | --- | --- |
| Provided by the host (`register`, `search`, `insert`, ...) | Property: `register: (route: PluginRoute) => void` | A new required field in a type the plugin passes fails the check |
| Implemented by the plugin: `PluginDefinition.start` and `stop`, `PluginRoute.handle`, `PluginCommand.handle`, `PluginChannelDefinition.authorize`, `PanelPluginDefinition.setup`, `PanelComposerAction.onActivate` | Method: `start(app: PluginAppCtx): unknown` | A new field in a type the host passes does not fail the check |

Generic members keep their type parameters on the arrow type. Breaking changes to what the host passes are still caught, because `PluginAppCtx`, `PluginReqCtx` and the other context types are exports with their own assertion.

Both SDK ESLint configs enable `@typescript-eslint/method-signature-style: ["error", "property"]`. Each of the seven members a plugin implements carries an `eslint-disable-next-line` with the reason.

The spike confirmed that the converted declarations of both SDKs pass against the `0.2.0` baseline with empty accepted lists. A plugin that implements a member with method shorthand still compiles.

### Accepted list

`accepted.json` is an array of `{ export, reason }`. `check` validates it before comparing: an unknown export name, a duplicate or an empty reason fails. An entry for an export that passes anyway is not an error, because `update` empties the list at the next release.

An entry exempts the whole export, not one failure. Binding an entry to a specific compiler message would be stricter, but messages change between TypeScript versions and with every further edit.

### Turbo, scripts and CI

- **SDK `package.json`:**
  - `"api:baseline": "abinest-api-baseline update"`
  - `"api:check": "abinest-api-baseline check"`
- **`turbo.json`:**
  - `api:check`: `dependsOn: ["build", "^build"]`. The `^build` part also builds `@abinest/api-baseline` and `@abinest/contracts`.
  - `api:baseline`: the same dependencies, with `cache: false`.
- **Root `changeset:version`:** `changeset version && turbo run api:baseline --filter="@abinest/plugin-sdk-*"`. Turbo runs the `build` dependency of a task even in packages without the script, so without the filter it would build both apps.
- **CI:** the Build job of `ci.yml` runs `pnpm exec turbo run api:check --filter="@abinest/plugin-sdk-*"` after `turbo run build`.
- **Ignored paths:**
  - `.api-check/` is gitignored.
  - `api-baseline/` in the SDK packages and `.api-check/` are ignored by Prettier and by both SDK ESLint configs. The Prettier pattern names the SDK packages, because `**/api-baseline/` would also match `packages/api-baseline`.

### Tool package

`packages/api-baseline` follows `packages/cli`:

- TypeScript, built with `tsc` into `dist/`;
- `bin` points to a committed `bin/abinest-api-baseline.js` that only loads `dist/bin.js`, so pnpm can link it before the first build. `files` lists `bin` and `dist`;
- tests with `node --test` against fixture packages written to a temporary directory, because `.gitignore` excludes the `dist/` and `node_modules/` a fixture needs;
- `typescript` as a dependency, and `zod` to validate `package.json` and `accepted.json`;
- published like the other packages;
- version `0.2.0`, so it joins the fixed `@abinest/*` group at the next version step.

## Risks / Trade-offs

- **The `0.2.0` baseline has method signatures for host functions and a property for `handle` and `authorize`.** Until `0.3.0` replaces it, a new required field in a type a plugin passes is not caught, and a new field in `PluginReqCtx` fails for `PluginRoute`. → Accepted. The gap closes at the next release; until then such an addition gets an accepted entry.
- **An accepted export hides later breaks in the same export until the next release.** This matters most for `PluginAppCtx`. → Accepted, since entries should be rare. The README tells the author to keep entries few and the reviewer to read every new entry.
- **A widened literal union in an input type fails.** For example, adding `HEAD` to `PluginHttpMethod` passes for that type but fails for `PluginRoute`. Making a required input field optional fails too. → Accepted entry with a reason.
- **A later SDK change lands between the version commit and the tag.** The baseline would then differ from what is published. → `RELEASING.md` says not to merge changes to the SDKs or `@abinest/contracts` between the two.
- **A new member that a plugin implements is written as a property.** Lint does not catch this. The next addition to its parameter type fails the check. → The README and the lint exceptions explain the rule.
- **Host code fails to type-check after the switch to property signatures.** `apps/api` and `apps/panel` implementations of SDK interfaces may surface parameter mismatches that bivariance used to hide. → Run `pnpm typecheck` over the whole monorepo in the same change and fix each mismatch there.
- **A nested union widening fails the check.** For example, a new `RoomKind` changes `PluginReqRoom.kind`. → The pull request adds the export to `accepted.json` with a reason; the review sees it.
- **A pull request regenerates the baseline to get past a failure.** → The failure message says not to. The review sees `api-baseline/types/` change outside a version commit. #154's skill flags it.
- **Module format of copied dependencies.** The `deps/` copy inherits the module format of the SDK package that holds it. This matters only if an ESM SDK ever imports a CommonJS workspace package. → The tool fails when a dependency's `type` differs from the package's own.
- **`typeToString` output changes between TypeScript versions.** → It only feeds the generated file, which is never committed.
- **Baselines add about 160 KB of committed declarations** to the server SDK. → Accepted. Pruning contracts to the files actually reached is a later optimisation if it matters.

## Migration Plan

1. Land the tool package and its tests.
2. Produce the first baselines from `0.2.0`:
   1. `git worktree add <scratch> 0.2.0`
   2. `pnpm install --frozen-lockfile` and `pnpm packages:build` in the worktree
   3. `pnpm --filter <sdk> api:baseline --from <scratch>/packages/<sdk>` for each SDK
   4. Remove the worktree.
3. Run `api:check` on the unchanged SDKs. It must pass with empty accepted lists.
4. Convert the SDK signature styles and enable the lint rule. `api:check` must still pass with empty accepted lists.
5. Wire up turbo, CI and `changeset:version`.

Rollback: remove the CI step. The baselines and the tool have no runtime effect.
