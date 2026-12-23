import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { API_BASELINE_USAGE, runApiBaseline } from "../src/cli.js";

import { check, writeSdk, type FixtureSdk } from "./fixture-sdk.js";

const BASELINE = "export interface Room { id: string; kind: string }\nexport type Id = string;\n";
const BROKEN = "export interface Room { id: string }\nexport type Id = string;\n";

function withAccepted(accepted: object[]): FixtureSdk {
  return {
    baseline: BASELINE,
    current: BROKEN,
    files: { "api-baseline/accepted.json": accepted },
  };
}

function withPeers(recorded: object | undefined, current: object): FixtureSdk {
  return {
    baseline: BASELINE,
    current: BASELINE,
    manifest: { peerDependencies: current },
    files: recorded && { "api-baseline/peer-dependencies.json": recorded },
  };
}

describe("accepted.json", () => {
  it("exempts a listed export", (t) => {
    assert.equal(check(t, withAccepted([{ export: "Room", reason: "kind was never set" }])), null);
  });

  it("allows an entry for an export that passes, without exempting others", (t) => {
    const report = check(t, withAccepted([{ export: "Id", reason: "left over" }]));
    assert.match(report ?? "", /^ {2}Room$/m);
  });

  it("rejects unknown exports, duplicates and entries without a reason", (t) => {
    const entries = [
      { export: "Room", reason: " " },
      { export: "Id", reason: "a" },
      { export: "Id", reason: "b" },
      { export: "Gone", reason: "c" },
      { export: "Room2" },
    ];
    assert.throws(
      () => check(t, withAccepted(entries)),
      (error: Error) => {
        assert.deepEqual(error.message.split("\n").slice(1), [
          '  - "Room" has no reason',
          '  - "Id" is listed more than once',
          '  - "Gone" is not an export of the baseline',
          '  - "Room2" has no reason',
          '  - "Room2" is not an export of the baseline',
        ]);
        return true;
      },
    );
  });
});

describe("peer dependencies", () => {
  it("names each added, removed and changed entry", (t) => {
    const report = check(
      t,
      withPeers(
        { vue: "^3.5.0", ui: "^1.0.0", same: "1" },
        { vue: "^3.6.0", icons: "^2.0.0", same: "1" },
      ),
    );
    assert.match(
      report ?? "",
      /peerDependencies\n {4}icons: added as "\^2\.0\.0"\n {4}ui: removed\n {4}vue: "\^3\.5\.0" is now "\^3\.6\.0"\n/,
    );
  });

  it("passes when the record is updated in the same change", (t) => {
    assert.equal(check(t, withPeers({ vue: "^3.6.0" }, { vue: "^3.6.0" })), null);
  });

  it("fails when peer dependencies appear without a record", (t) => {
    assert.match(check(t, withPeers(undefined, { vue: "^3.5.0" })) ?? "", /vue: added/);
  });
});

describe("check command", () => {
  function run(dir: string, args: string[]): { code: number; written: string } {
    let written = "";
    const code = runApiBaseline(args, dir, {
      write(chunk: string) {
        written += chunk;
      },
    });
    return { code, written };
  }

  it("is silent when the package matches", (t) => {
    const dir = writeSdk(t, { baseline: BASELINE, current: BASELINE });
    assert.deepEqual(run(dir, ["check"]), { code: 0, written: "" });
    assert.deepEqual(run(dir, ["check", "--from", "."]), { code: 1, written: API_BASELINE_USAGE });
  });

  it("prints each failing export, the reason and how to resolve it", (t) => {
    const dir = writeSdk(t, {
      baseline: BASELINE,
      current: "export interface Room { id: string }\n",
      manifest: { peerDependencies: { vue: "^3.5.0" } },
    });
    const { code, written } = run(dir, ["check"]);
    assert.equal(code, 1);
    assert.equal(
      written,
      `@x/sdk does not match its last release.

  Id
    export removed

  Room
    Type 'current.Room' does not satisfy the constraint 'baseline.Room'.
      Property 'kind' is missing in type 'current.Room' but required in type 'baseline.Room'.
    field removed: Type 'keyof Room' does not satisfy the constraint '"id"'.
      Type '"kind"' is not assignable to type '"id"'.

  peerDependencies
    vue: added as "^3.5.0"

Restore the listed exports, or remove them under the deprecation policy: deprecate in one
release, remove in a later one. If existing plugins keep working, add the export with a
reason to api-baseline/accepted.json.
If the peer dependency change is intended, update api-baseline/peer-dependencies.json.
Do not regenerate the baseline in a pull request: that hides the break. A release does it.
`,
    );
  });
});
