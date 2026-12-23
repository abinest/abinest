import assert from "node:assert/strict";
import { realpathSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";

import { readPackageInfo } from "../src/package-info.js";

import { linkDependency, tempDir, writeFixture } from "./fixture-package.js";

const SDK = { name: "@x/sdk", types: "./dist/index.d.ts" };
const BUILD = { "dist/index.d.ts": "export type A = string;\n" };

describe("readPackageInfo", () => {
  it("reads the types entry, workspace dependencies and peer dependencies", (t) => {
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
      ...BUILD,
    });
    const sdk = writeFixture(join(root, "sdk"), {
      "package.json": {
        ...SDK,
        exports: { ".": { types: "./dist/index.d.ts" }, "./package.json": "./package.json" },
        dependencies: { "@x/contracts": "workspace:*", zod: "^4.0.0" },
        peerDependencies: { vue: "^3.5.0" },
      },
      ...BUILD,
    });
    linkDependency(sdk, "@x/contracts", contracts);

    const dependencyDir = realpathSync(contracts);
    assert.deepEqual(readPackageInfo(sdk), {
      name: "@x/sdk",
      typesEntry: join(sdk, "dist/index.d.ts"),
      dependencies: [
        {
          name: "@x/contracts",
          typesEntry: join(dependencyDir, "dist/index.d.ts"),
          subpaths: new Map([
            ["@x/contracts/engines", join(dependencyDir, "dist/plugins/engines.d.ts")],
          ]),
        },
      ],
      peerDependencies: { vue: "^3.5.0" },
    });
  });

  it("rejects a second typed subpath export", (t) => {
    const sdk = writeFixture(tempDir(t), {
      "package.json": {
        ...SDK,
        exports: {
          ".": { types: "./dist/index.d.ts" },
          "./extra": { import: { types: "./dist/extra.d.ts" } },
        },
      },
      ...BUILD,
    });
    assert.throws(() => readPackageInfo(sdk), /@x\/sdk exports types from "\.\/extra"/);
  });

  it("rejects a workspace dependency of another module format", (t) => {
    const root = tempDir(t);
    const contracts = writeFixture(join(root, "contracts"), {
      "package.json": { name: "@x/contracts", types: "./dist/index.d.ts" },
      ...BUILD,
    });
    const sdk = writeFixture(join(root, "sdk"), {
      "package.json": { ...SDK, type: "module", dependencies: { "@x/contracts": "workspace:*" } },
      ...BUILD,
    });
    linkDependency(sdk, "@x/contracts", contracts);
    assert.throws(
      () => readPackageInfo(sdk),
      /@x\/contracts is "commonjs" but @x\/sdk is "module"/,
    );
  });

  it("rejects a package that is not built or has no types entry", (t) => {
    const root = tempDir(t);
    const unbuilt = writeFixture(join(root, "unbuilt"), { "package.json": SDK });
    const untyped = writeFixture(join(root, "untyped"), { "package.json": { name: "@x/untyped" } });
    assert.throws(() => readPackageInfo(unbuilt), /build @x\/sdk first/);
    assert.throws(() => readPackageInfo(untyped), /@x\/untyped has no "types" entry/);
  });
});
