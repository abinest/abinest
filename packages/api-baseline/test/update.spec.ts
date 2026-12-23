import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it, type TestContext } from "node:test";

import ts from "typescript";

import { updateBaseline } from "../src/update.js";

import { linkDependency, tempDir, writeFixture } from "./fixture-package.js";

function writeSdk(t: TestContext): { sdk: string; contracts: string } {
  const root = tempDir(t);
  const contracts = writeFixture(join(root, "contracts"), {
    "package.json": {
      name: "@x/contracts",
      types: "./dist/index.d.ts",
      exports: {
        ".": { types: "./dist/index.d.ts" },
        "./engines": { types: "./dist/plugins/engines.d.ts" },
      },
    },
    "dist/index.d.ts": 'export * from "./user.js";\n//# sourceMappingURL=index.d.ts.map\n',
    "dist/user.d.ts": "export interface User {\n  id: string;\n}\n",
    "dist/user.d.ts.map": "{}",
    "dist/user.js": "",
    "dist/plugins/engines.d.ts": "export type Range = string;\n",
  });
  const sdk = writeFixture(join(root, "sdk"), {
    "package.json": {
      name: "@x/sdk",
      types: "./dist/index.d.ts",
      dependencies: { "@x/contracts": "workspace:*" },
      peerDependencies: { vue: "^3.5.0" },
    },
    "dist/index.d.ts": [
      'import { type User } from "@x/contracts";',
      'export type { User as PluginUser } from "@x/contracts";',
      'export type { Range } from "@x/contracts/engines";',
      'export { nested } from "./nested/deep.js";',
      'export type Label = "@x/contracts";',
      "export interface Ctx {\n  user: User;\n}",
      "//# sourceMappingURL=index.d.ts.map",
    ].join("\n"),
    "dist/nested/deep.d.ts":
      'export declare const nested: import("@x/contracts").User;\nexport type Z = import("zod").ZodType;\n',
  });
  linkDependency(sdk, "@x/contracts", contracts);
  return { sdk, contracts };
}

function read(dir: string, path: string): string {
  return readFileSync(join(dir, "api-baseline", path), "utf8");
}

function listBaseline(dir: string): string[] {
  return readdirSync(join(dir, "api-baseline"), { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name).slice(join(dir, "api-baseline").length + 1))
    .sort();
}

describe("updateBaseline", () => {
  it("copies only the declarations, without source map comments", (t) => {
    const { sdk } = writeSdk(t);
    updateBaseline(sdk);
    assert.deepEqual(listBaseline(sdk), [
      "accepted.json",
      "deps/@x/contracts/index.d.ts",
      "deps/@x/contracts/plugins/engines.d.ts",
      "deps/@x/contracts/user.d.ts",
      "peer-dependencies.json",
      "types/index.d.ts",
      "types/nested/deep.d.ts",
    ]);
    assert.equal(read(sdk, "deps/@x/contracts/index.d.ts"), 'export * from "./user.js";\n');
    assert.doesNotMatch(read(sdk, "types/index.d.ts"), /sourceMappingURL/);
  });

  it("rewrites only the module specifiers of copied dependencies", (t) => {
    const { sdk } = writeSdk(t);
    updateBaseline(sdk);
    assert.equal(
      read(sdk, "types/index.d.ts"),
      [
        'import { type User } from "../deps/@x/contracts/index.js";',
        'export type { User as PluginUser } from "../deps/@x/contracts/index.js";',
        'export type { Range } from "../deps/@x/contracts/plugins/engines.js";',
        'export { nested } from "./nested/deep.js";',
        'export type Label = "@x/contracts";',
        "export interface Ctx {\n  user: User;\n}\n",
      ].join("\n"),
    );
    assert.equal(
      read(sdk, "types/nested/deep.d.ts"),
      'export declare const nested: import("../../deps/@x/contracts/index.js").User;\n' +
        'export type Z = import("zod").ZodType;\n',
    );
  });

  it("resolves a dependency to its copy after the live package changes", (t) => {
    const { sdk, contracts } = writeSdk(t);
    updateBaseline(sdk);
    writeFixture(contracts, {
      "dist/user.d.ts": "export interface User {\n  renamed: string;\n}\n",
    });

    const entry = join(sdk, "api-baseline/types/index.d.ts");
    const program = ts.createProgram([entry], {
      module: ts.ModuleKind.NodeNext,
      moduleResolution: ts.ModuleResolutionKind.NodeNext,
      types: [],
    });
    const checker = program.getTypeChecker();
    const source = program.getSourceFile(entry);
    const moduleSymbol = source && checker.getSymbolAtLocation(source);
    const user = moduleSymbol
      ? checker.getExportsOfModule(moduleSymbol).find(({ name }) => name === "PluginUser")
      : undefined;
    assert.ok(user);
    const type = checker.getDeclaredTypeOfSymbol(checker.getAliasedSymbol(user));
    assert.deepEqual(
      type.getProperties().map(({ name }) => name),
      ["id"],
    );
  });

  it("records peer dependencies and starts with an empty accepted list", (t) => {
    const { sdk } = writeSdk(t);
    updateBaseline(sdk);
    assert.equal(read(sdk, "peer-dependencies.json"), '{\n  "vue": "^3.5.0"\n}\n');
    assert.equal(read(sdk, "accepted.json"), "[]\n");
  });

  it("replaces the previous baseline completely", (t) => {
    const { sdk } = writeSdk(t);
    updateBaseline(sdk);
    writeFixture(sdk, {
      "api-baseline/accepted.json": [{ export: "Ctx", reason: "test" }],
      "api-baseline/types/removed.d.ts": "export {};\n",
      "package.json": { name: "@x/sdk", types: "./dist/index.d.ts" },
      "dist/index.d.ts": "export type A = string;\n",
    });
    updateBaseline(sdk);
    assert.deepEqual(listBaseline(sdk), [
      "accepted.json",
      "types/index.d.ts",
      "types/nested/deep.d.ts",
    ]);
    assert.equal(read(sdk, "accepted.json"), "[]\n");
    assert.equal(read(sdk, "types/index.d.ts"), "export type A = string;\n");
  });

  it("keeps the previous baseline when the package cannot be read", (t) => {
    const { sdk } = writeSdk(t);
    updateBaseline(sdk);
    const before = listBaseline(sdk);
    writeFixture(sdk, { "package.json": { name: "@x/sdk", types: "./dist/missing.d.ts" } });
    assert.throws(() => {
      updateBaseline(sdk);
    }, /build @x\/sdk first/);
    assert.deepEqual(listBaseline(sdk), before);
  });

  it("reads another checkout of the package", (t) => {
    const { sdk: released } = writeSdk(t);
    const current = writeFixture(tempDir(t), {
      "package.json": { name: "@x/sdk", types: "./dist/index.d.ts" },
    });
    updateBaseline(current, released);
    assert.match(read(current, "types/index.d.ts"), /PluginUser/);
    assert.ok(existsSync(join(current, "api-baseline/deps/@x/contracts/user.d.ts")));
    assert.ok(!existsSync(join(released, "api-baseline")));
  });

  it("rejects a checkout of a different package", (t) => {
    const { sdk, contracts } = writeSdk(t);
    assert.throws(() => {
      updateBaseline(contracts, sdk);
    }, /holds @x\/sdk, not @x\/contracts/);
  });
});
