import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";

import { API_BASELINE_USAGE, runApiBaseline } from "../src/cli.js";

import { tempDir, writeFixture } from "./fixture-package.js";

const SDK = {
  "package.json": { name: "@x/sdk", types: "./dist/index.d.ts" },
  "dist/index.d.ts": "export type A = string;\n",
};

function run(args: string[], cwd: string): { code: number; written: string } {
  let written = "";
  const code = runApiBaseline(args, cwd, {
    write(chunk: string) {
      written += chunk;
    },
  });
  return { code, written };
}

describe("runApiBaseline", () => {
  it("prints usage for unknown commands and options", (t) => {
    const dir = tempDir(t);
    for (const args of [[], ["publish"], ["update", "extra"], ["update", "--from"], ["--force"]]) {
      assert.deepEqual(run(args, dir), { code: 1, written: API_BASELINE_USAGE });
    }
  });

  it("resolves --from against the working directory", (t) => {
    const root = tempDir(t);
    writeFixture(join(root, "released"), SDK);
    const current = writeFixture(join(root, "current"), { "package.json": SDK["package.json"] });
    assert.deepEqual(run(["update", "--from", "../released"], current), { code: 0, written: "" });
    assert.ok(existsSync(join(current, "api-baseline/types/index.d.ts")));
  });

  it("reports an unusable package without a stack trace", (t) => {
    const dir = tempDir(t);
    assert.deepEqual(run(["update"], dir), {
      code: 1,
      written: `${join(dir, "package.json")} does not exist\n`,
    });
  });
});
