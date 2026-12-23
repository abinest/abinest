import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it, type TestContext } from "node:test";

import { checkBaseline } from "../src/check.js";
import { API_BASELINE_USAGE, runApiBaseline } from "../src/cli.js";
import { updateBaseline } from "../src/update.js";

import { linkDependency, tempDir, writeFixture } from "./fixture-package.js";
import { check, writeSdk, type FixtureSdk } from "./fixture-sdk.js";

const BASELINE = "export interface Room { id: string; kind: string }\nexport type Id = string;\n";
const CHANGED =
  "export interface Room { id: string; kind: string | null }\nexport type Id = string;\n";

function withAccepted(accepted: object[]): FixtureSdk {
  return {
    baseline: BASELINE,
    current: CHANGED,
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

function section(report: string | null, title: string): string[] {
  const lines = (report ?? "").split("\n");
  const start = lines.indexOf(`${title}:`);
  return start === -1 ? [] : lines.slice(start + 1, lines.indexOf("", start));
}

describe("accepted.json", () => {
  it("exempts a listed export", (t) => {
    assert.equal(check(t, withAccepted([{ export: "Room", reason: "kind was never set" }])), null);
  });

  it("exempts a widened union inside a listed export", (t) => {
    const room = (kinds: string): string =>
      `type Kind = ${kinds};\nexport interface Room { kind: Kind }\nexport {};\n`;
    const sdk = {
      baseline: room('"CHAT" | "GROUP"'),
      current: room('"CHAT" | "GROUP" | "PLUGIN"'),
    };
    assert.match(check(t, sdk) ?? "", /^ {2}Room$/m);
    const accepted = [{ export: "Room", reason: "plugins ignore unknown kinds" }];
    assert.equal(check(t, { ...sdk, files: { "api-baseline/accepted.json": accepted } }), null);
  });

  it("never covers a removal", (t) => {
    const baseline = `
export declare function escapeText(text: string): string;
export type Method = "GET" | "PATCH";
export declare const SLOTS: readonly ["header", "footer"];
export interface AppCtx { users: { get(): string; search(): string }; name: string }
`;
    const listed = ["escapeText", "Method", "SLOTS", "AppCtx"];
    const report = check(t, {
      baseline,
      current: `
export type Method = "GET";
export declare const SLOTS: readonly ["header"];
export interface AppCtx { users: { get(): string }; name: string | null }
`,
      files: {
        "api-baseline/accepted.json": listed.map((name) => ({ export: name, reason: "unused" })),
      },
    });
    assert.deepEqual(section(report, "Removed"), [
      "  escapeText: not deprecated in the last release",
      '  Method "PATCH": not deprecated in the last release',
      "  AppCtx.users.search: not deprecated in the last release",
      '  SLOTS "footer": not deprecated in the last release',
    ]);
    assert.doesNotMatch(report ?? "", /^Changed/m);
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
      /^Changed peerDependencies:\n {2}icons: added as "\^2\.0\.0"\n {2}ui: removed\n {2}vue: "\^3\.5\.0" is now "\^3\.6\.0"\n/m,
    );
  });

  it("passes when the record is updated in the same change", (t) => {
    assert.equal(check(t, withPeers({ vue: "^3.6.0" }, { vue: "^3.6.0" })), null);
  });

  it("fails when peer dependencies appear without a record", (t) => {
    assert.match(check(t, withPeers(undefined, { vue: "^3.5.0" })) ?? "", /vue: added/);
  });
});

describe("removals under the deprecation policy", () => {
  const app = (search: string): string => `
export interface AppCtx {
  readonly users: {
    get(id: string): string;
    ${search}
  };
}
export interface Definition { start(app: AppCtx): unknown }
`;
  const SEARCH = "search(query: string): string[];";
  const deprecated = (version: string, declaration: string): string =>
    `/** @deprecated ${version} Use something else. */\n${declaration}`;

  it("passes a deprecated method once the floor allows it, without touching the baseline", (t) => {
    const dir = writeSdk(t, {
      baseline: app(deprecated("0.4.0", SEARCH)),
      current: app(""),
    });
    const file = join(dir, "api-baseline/types/index.d.ts");
    const before = readFileSync(file, "utf8");
    assert.equal(checkBaseline({ dir, minSupportedVersion: "0.4.0" }), null);
    assert.equal(checkBaseline({ dir, minSupportedVersion: "0.10.0" }), null);
    assert.equal(readFileSync(file, "utf8"), before);
    assert.deepEqual(readdirSync(join(dir, "api-baseline"), { recursive: true }).sort(), [
      "accepted.json",
      "types",
      "types/index.d.ts",
    ]);
  });

  it("passes deprecated exports, fields and enum members", (t) => {
    const baseline = `
${deprecated("0.3.0", "export declare function escapeText(text: string): string;")}
export interface Room {
  id: string;
  ${deprecated("0.4.0", "kind: string;")}
}
export declare enum Kind {
  A = "a",
  ${deprecated("0.4.0", 'B = "b"')}
}
`;
    const current = 'export interface Room { id: string }\nexport declare enum Kind { A = "a" }\n';
    assert.equal(check(t, { baseline, current, minSupportedVersion: "0.4.0" }), null);
  });

  it("names a floor that is too low", (t) => {
    const report = check(t, { baseline: app(deprecated("0.4.0", SEARCH)), current: app("") });
    assert.match(
      report ?? "",
      /AppCtx\.users\.search: deprecated since 0\.4\.0, but the minimum supported version is 0\.2\.0/,
    );
    assert.match(
      report ?? "",
      /PLUGIN_MIN_SUPPORTED_VERSION in @abinest\/contracts to at least 0\.4\.0 /,
    );
  });

  it("names the highest version that the removals need", (t) => {
    const room = `
export interface Room {
  id: string;
  ${deprecated("0.10.0", "kind: string;")}
  ${deprecated("0.9.0", "name: string;")}
}
`;
    const report = check(t, { baseline: room, current: "export interface Room { id: string }\n" });
    assert.match(report ?? "", /at least 0\.10\.0 /);
    assert.doesNotMatch(report ?? "", /at least 0\.9\.0/);
  });

  it("fails an item that the baseline does not mark, whatever the floor", (t) => {
    const report = check(t, {
      baseline: app(SEARCH),
      current: app(""),
      minSupportedVersion: "1.0.0",
    });
    assert.match(report ?? "", /AppCtx\.users\.search: not deprecated in the last release/);
    assert.doesNotMatch(report ?? "", /PLUGIN_MIN_SUPPORTED_VERSION/);
  });

  it("fails a member of a deprecated object that stays", (t) => {
    const ctx = (members: string): string => `
export interface AppCtx {
  ${deprecated("0.4.0", `users: { get(): string; ${members} };`)}
}
`;
    const report = check(t, {
      baseline: ctx("search(): string"),
      current: ctx(""),
      minSupportedVersion: "0.4.0",
    });
    assert.match(report ?? "", /AppCtx\.users\.search: not deprecated/);
  });

  it("fails a deprecated function that changes instead of going away", (t) => {
    const escape = (parameters: string): string =>
      deprecated("0.4.0", `export declare function escapeText(${parameters}): string;\n`);
    const report = check(t, {
      baseline: escape("text: string"),
      current: escape("text: string, mode: string"),
      minSupportedVersion: "0.4.0",
    });
    assert.match(report ?? "", /^ {2}escapeText$/m);
  });

  it("passes a deprecated field of a copied dependency in every export that holds it", (t) => {
    const user = (email: string): string => `
interface Text { output: string }
type Infer<S> = { [K in keyof S]: S[K] extends { output: infer O } ? O : never };
declare const UserSchema: {
  id: Text;
  ${email}
};
export type User = Infer<typeof UserSchema>;
export {};
`;
    const index = (specifier: string): string => `
import type { User } from "${specifier}";
export type { User as PluginUser } from "${specifier}";
export interface Page { items: User[] }
export interface AppCtx { users: { get(): Promise<User | null> } }
`;
    const dir = writeSdk(t, {
      baseline: index("../deps/contracts/index.js"),
      current: index("./contracts.js"),
      files: {
        "api-baseline/deps/contracts/index.d.ts": user(deprecated("0.4.0", "email: Text;")),
        "dist/contracts.d.ts": user(""),
      },
    });
    assert.equal(checkBaseline({ dir, minSupportedVersion: "0.4.0" }), null);
    assert.match(
      checkBaseline({ dir, minSupportedVersion: "0.2.0" }) ?? "",
      /PluginUser\.email: deprecated since 0\.4\.0/,
    );
  });
});

describe("removed union members", () => {
  const routes = (method: string): string => `
export type Method = ${method};
export interface Route { method: Method; handle: (method: Method) => void }
export interface AppCtx { register: (route: Route) => void }
`;
  const TAGGED = `"GET"
/** @deprecated 0.4.0 Use PUT. */
 | "PATCH" | "DELETE"`;

  it("passes a deprecated member, also for the types that use the union", (t) => {
    for (const tagged of [
      TAGGED,
      '"GET" | /** @deprecated 0.4.0 Use PUT. */ "PATCH" | "DELETE"',
      '"GET"\n/**\n * Partial update | patch.\n *\n * @deprecated 0.4.0 Use PUT\n *   instead.\n */\n | "PATCH" | "DELETE"',
      '\n/** @deprecated 0.4.0 */\n"PATCH" | "GET" | "DELETE"',
    ]) {
      const sdk = { baseline: routes(tagged), current: routes('"GET" | "DELETE"') };
      assert.equal(check(t, { ...sdk, minSupportedVersion: "0.4.0" }), null);
      assert.match(check(t, sdk) ?? "", /Method "PATCH": deprecated since 0\.4\.0/);
    }
  });

  it("passes when every member is replaced", (t) => {
    const sdk = {
      baseline: 'export type Method = /** @deprecated 0.4.0 */ "GET";\n',
      current: 'export type Method = "POST";\n',
    };
    assert.equal(check(t, { ...sdk, minSupportedVersion: "0.4.0" }), null);
  });

  it("fails the neighbours of a deprecated member", (t) => {
    for (const [current, removed] of [
      ['"GET" | "PATCH"', "DELETE"],
      ['"PATCH" | "DELETE"', "GET"],
    ] as const) {
      const report = check(t, {
        baseline: routes(TAGGED),
        current: routes(current),
        minSupportedVersion: "0.4.0",
      });
      assert.match(report ?? "", new RegExp(`Method "${removed}": not deprecated`));
    }
  });

  it("does not take a comment that trails the previous member", (t) => {
    const report = check(t, {
      baseline: routes('"GET" | "PATCH" /** @deprecated 0.4.0 */ | "DELETE"'),
      current: routes('"GET" | "PATCH"'),
      minSupportedVersion: "0.4.0",
    });
    assert.match(report ?? "", /Method "DELETE": not deprecated/);
  });

  it("fails a member of a derived union or of a constant tuple", (t) => {
    const slots = (ids: string, statuses: string): string => `
export declare const SLOTS: readonly [${ids}];
export type Slot = (typeof SLOTS)[number];
declare const STATUS: { ${statuses} };
export type Status = keyof typeof STATUS;
export {};
`;
    const report = check(t, {
      baseline: slots('"header", /** @deprecated 0.4.0 */ "footer"', "open: 1; closed: 2"),
      current: slots('"header"', "open: 1"),
      minSupportedVersion: "0.4.0",
    });
    for (const path of ['SLOTS "footer"', 'Slot "footer"', 'Status "closed"']) {
      assert.match(report ?? "", new RegExp(`${path}: not deprecated in the last release`));
    }
  });

  it("follows a union that it is an alias of", (t) => {
    const alias = (method: string): string => `${routes(method)}export type Verb = Method;\n`;
    const sdk = { baseline: alias(TAGGED), current: alias('"GET" | "DELETE"') };
    assert.equal(check(t, { ...sdk, minSupportedVersion: "0.4.0" }), null);
  });
});

describe("deprecation tags", () => {
  const tagged = (tag: string): string =>
    `/** ${tag} */\nexport declare function escapeText(text: string): string;\n`;
  const invalid = (report: string | null): string[] =>
    section(report, "Deprecated without a version");

  function checkTag(t: TestContext, tag: string, accepted: object[] = []): string[] {
    return invalid(
      check(t, {
        baseline: "export declare function escapeText(text: string): string;\n",
        current: tagged(tag),
        files: { "api-baseline/accepted.json": accepted },
      }),
    );
  }

  it("accepts a tag that starts with a version", (t) => {
    const baseline = "export declare function escapeText(text: string): string;\n";
    for (const tag of ["@deprecated 0.4.0 Use fooTo.", "@deprecated 0.4.0"]) {
      assert.equal(check(t, { baseline, current: tagged(tag) }), null);
    }
  });

  it("rejects a missing or incomplete version", (t) => {
    for (const tag of [
      "@deprecated",
      "@deprecated Use fooTo.",
      "@deprecated 0.4 Use fooTo.",
      "@deprecated v0.4.0 Use fooTo.",
      "@deprecated 0.4.0-beta Use fooTo.",
    ]) {
      assert.deepEqual(checkTag(t, tag), [`  dist/index.d.ts:1: ${tag}`]);
    }
  });

  it("is not covered by an accepted entry", (t) => {
    assert.deepEqual(
      checkTag(t, "@deprecated Use fooTo.", [{ export: "escapeText", reason: "unused" }]),
      ["  dist/index.d.ts:1: @deprecated Use fooTo."],
    );
  });

  it("finds tags of nested members, export specifiers and union members once", (t) => {
    const report = check(t, {
      baseline: "export {};\n",
      current: {
        "index.d.ts": `export {
  /** @deprecated */
  a,
} from "./values.js";
export interface Ctx {
  users: {
    /** @deprecated Use get. */
    search(query: string): string;
  };
}
export type Method = "GET"
/**
 * Partial update.
 *
 * @deprecated Use PUT.
 */
 | "PATCH" | /** @deprecated 0.4.0 Use PUT. */ "DELETE" | /** @deprecated 0.4 */ "HEAD";
`,
        "values.d.ts": "export declare const a: string;\n",
      },
    });
    assert.deepEqual(invalid(report), [
      "  dist/index.d.ts:2: @deprecated",
      "  dist/index.d.ts:7: @deprecated Use get.",
      "  dist/index.d.ts:15: @deprecated Use PUT.",
      "  dist/index.d.ts:17: @deprecated 0.4",
    ]);
  });

  it("checks the workspace dependencies that the package loads, but no library", (t) => {
    const root = tempDir(t);
    const contracts = writeFixture(join(root, "contracts"), {
      "package.json": { name: "@x/contracts", types: "./dist/index.d.ts" },
      "dist/index.d.ts": 'export type { User } from "./user.js";\n',
      "dist/user.d.ts":
        "export interface User {\n  id: string;\n  /** @deprecated Use id. */\n  key: string;\n}\n",
      "dist/unused.d.ts": "/** @deprecated */\nexport declare const unused: string;\n",
    });
    const sdk = writeFixture(join(root, "sdk"), {
      "package.json": {
        name: "@x/sdk",
        types: "./dist/index.d.ts",
        dependencies: { "@x/contracts": "workspace:*" },
      },
      "tsconfig.json": {
        compilerOptions: { module: "NodeNext", strict: true, types: [] },
        include: ["src"],
      },
      "src/index.ts": "export {};\n",
      "node_modules/ui/package.json": { name: "ui", types: "./index.d.ts" },
      "node_modules/ui/index.d.ts":
        "/** @deprecated Use Ref. */\nexport interface Component { render: () => string }\n",
      "dist/index.d.ts":
        'export type { User } from "@x/contracts";\nexport type { Component } from "ui";\n',
    });
    linkDependency(sdk, "@x/contracts", contracts);
    updateBaseline(sdk);
    assert.deepEqual(invalid(checkBaseline({ dir: sdk, minSupportedVersion: "0.2.0" })), [
      "  ../contracts/dist/user.d.ts:3: @deprecated Use id.",
    ]);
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

  const ROOM = `
export interface Room {
  id: string;
  kind: string;
  /** @deprecated 0.4.0 Use id. */
  key: string;
}
`;
  const REGENERATE =
    "Do not regenerate the baseline in a pull request: that hides the break. A release does it.\n";

  function report(t: TestContext, sdk: FixtureSdk): string {
    const { code, written } = run(writeSdk(t, sdk), ["check"]);
    assert.equal(code, 1);
    return written;
  }

  it("explains a removal without a deprecation", (t) => {
    assert.equal(
      report(t, { baseline: ROOM, current: ROOM.replace("  kind: string;\n", "") }),
      `@x/sdk does not match its last release.

Removed:
  Room.kind: not deprecated in the last release

Restore an item that was not deprecated, or follow the deprecation policy: deprecate it now
and remove it in a later release.
An entry in api-baseline/accepted.json does not cover a removal.
${REGENERATE}`,
    );
  });

  it("explains a removal that needs a higher floor", (t) => {
    assert.equal(
      report(t, { baseline: ROOM, current: ROOM.replace("  key: string;\n", "") }),
      `@x/sdk does not match its last release.

Removed:
  Room.key: deprecated since 0.4.0, but the minimum supported version is 0.2.0

Raise PLUGIN_MIN_SUPPORTED_VERSION in @abinest/contracts to at least 0.4.0 to remove the
deprecated items.
An entry in api-baseline/accepted.json does not cover a removal.
${REGENERATE}`,
    );
  });

  it("explains a type change", (t) => {
    assert.equal(
      report(t, { baseline: ROOM, current: ROOM.replace("kind: string", "kind: string | null") }),
      `@x/sdk does not match its last release.

Changed:
  Room
    Type 'current.Room' does not satisfy the constraint 'baseline.Room'.
      Types of property 'kind' are incompatible.
        Type 'string | null' is not assignable to type 'string'.
          Type 'null' is not assignable to type 'string'.

Restore the changed exports. If existing plugins keep working, add the export with a reason
to api-baseline/accepted.json.
${REGENERATE}`,
    );
  });

  it("puts every kind of failure in its own section", (t) => {
    assert.equal(
      report(t, {
        baseline: `${ROOM}export type Id = string;\n`,
        current: `
export interface Room {
  /** @deprecated Use name. */
  id: string | null;
}
`,
        manifest: { peerDependencies: { vue: "^3.5.0" } },
      }),
      `@x/sdk does not match its last release.

Removed:
  Room.kind: not deprecated in the last release
  Room.key: deprecated since 0.4.0, but the minimum supported version is 0.2.0
  Id: not deprecated in the last release

Changed:
  Room
    Type 'current.Room' does not satisfy the constraint 'baseline.Room'.
      Types of property 'id' are incompatible.
        Type 'string | null' is not assignable to type 'string'.
          Type 'null' is not assignable to type 'string'.

Deprecated without a version:
  dist/index.d.ts:3: @deprecated Use name.

Changed peerDependencies:
  vue: added as "^3.5.0"

Restore an item that was not deprecated, or follow the deprecation policy: deprecate it now
and remove it in a later release.
Raise PLUGIN_MIN_SUPPORTED_VERSION in @abinest/contracts to at least 0.4.0 to remove the
deprecated items.
An entry in api-baseline/accepted.json does not cover a removal.
Restore the changed exports. If existing plugins keep working, add the export with a reason
to api-baseline/accepted.json.
Start the text of each @deprecated tag with the release that introduced the replacement, such
as 0.4.0. Without a replacement, name the release that deprecates the item.
If the peer dependency change is intended, update api-baseline/peer-dependencies.json.
${REGENERATE}`,
    );
  });
});
