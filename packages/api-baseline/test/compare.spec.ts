import assert from "node:assert/strict";
import { join } from "node:path";
import { describe, it } from "node:test";

import { checkBaseline } from "../src/check.js";
import { updateBaseline } from "../src/update.js";

import { linkDependency, tempDir, writeFixture } from "./fixture-package.js";
import { check, compare, failingExports } from "./fixture-sdk.js";

const SERVER = `
export interface ReqCtx { user: string; body: unknown }
export interface Route { path: string; roomKinds?: readonly string[]; handle(req: ReqCtx): unknown }
export interface AppCtx {
  readonly routes: { register: (route: Route) => void };
  readonly users: { get: (id: string) => string; search: (query: string) => string[] };
}
export interface Definition { start(app: AppCtx): unknown }
export declare function define(definition: Definition): Definition;
export declare function escapeText(text: string): string;
`;

function edit(text: string, from: string, to: string): string {
  assert.equal(text.split(from).length, 2, `"${from}" must occur once`);
  return text.replace(from, to);
}

describe("compareDeclarations", () => {
  it("passes an unchanged package", (t) => {
    assert.deepEqual(failingExports(t, SERVER, SERVER), []);
  });

  it("fails a removed export", (t) => {
    const current = edit(SERVER, "export declare function escapeText(text: string): string;", "");
    assert.deepEqual(failingExports(t, SERVER, current), ["escapeText"]);
  });

  it("fails a removed field", (t) => {
    const names = failingExports(t, SERVER, edit(SERVER, "; body: unknown", ""));
    assert.deepEqual(names, ["ReqCtx"]);
  });

  it("fails a removed optional field", (t) => {
    const current = edit(SERVER, " roomKinds?: readonly string[];", "");
    assert.deepEqual(failingExports(t, SERVER, current), ["Route"]);
  });

  it("fails a removed method", (t) => {
    const current = edit(SERVER, "; search: (query: string) => string[]", "");
    assert.ok(failingExports(t, SERVER, current).includes("AppCtx"));
  });

  it("fails a new required parameter", (t) => {
    const current = edit(
      SERVER,
      "escapeText(text: string)",
      "escapeText(text: string, mode: string)",
    );
    assert.deepEqual(failingExports(t, SERVER, current), ["escapeText"]);
  });

  it("fails a field that may now be null", (t) => {
    const current = edit(SERVER, "user: string;", "user: string | null;");
    assert.deepEqual(failingExports(t, SERVER, current), ["ReqCtx"]);
  });

  it("fails a new required field in a type passed to a host function", (t) => {
    const current = edit(SERVER, "Route { path", "Route { title: string; path");
    assert.deepEqual(failingExports(t, SERVER, current), ["AppCtx"]);
  });

  it("passes new exports, optional fields and optional parameters", (t) => {
    let current = `${SERVER}export type Extra = string;\n`;
    current = edit(current, "Route { path", "Route { title?: string; path");
    current = edit(current, "escapeText(text: string)", "escapeText(text: string, mode?: string)");
    assert.deepEqual(failingExports(t, SERVER, current), []);
  });

  it("passes new members of the contexts the host passes to a plugin", (t) => {
    let current = edit(
      SERVER,
      "readonly routes",
      "readonly files: { get: () => string };\n  readonly routes",
    );
    current = edit(current, "ReqCtx { user", "ReqCtx { requestId: string; user");
    assert.deepEqual(failingExports(t, SERVER, current), []);
  });

  it("fails a removed field of a copied dependency", (t) => {
    const root = tempDir(t);
    const user = (fields: string): string => `export interface User { ${fields} }\n`;
    const contracts = writeFixture(join(root, "contracts"), {
      "package.json": { name: "@x/contracts", types: "./dist/index.d.ts" },
      "dist/index.d.ts": user("id: string; name: string"),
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
      "dist/index.d.ts": 'export type { User as PluginUser } from "@x/contracts";\n',
    });
    linkDependency(sdk, "@x/contracts", contracts);
    updateBaseline(sdk);
    assert.equal(checkBaseline({ dir: sdk, minSupportedVersion: "0.2.0" }), null);

    writeFixture(contracts, { "dist/index.d.ts": user("id: string") });
    assert.match(
      checkBaseline({ dir: sdk, minSupportedVersion: "0.2.0" }) ?? "",
      /PluginUser\.name: not deprecated/,
    );
  });
});

describe("differences next to a removal", () => {
  const ctx = (members: string): string => `export interface Ctx { id: string; ${members} }\n`;

  it("still reports a widened field", (t) => {
    const { removals, changes } = compare(
      t,
      ctx("kind: string; gone: string"),
      ctx("kind: string | null"),
    );
    assert.deepEqual(
      removals.map(({ path }) => path),
      ["Ctx.gone"],
    );
    assert.match(changes.get("Ctx")?.join("\n") ?? "", /'kind' are incompatible/);
  });

  it("reports only the removal when nothing else changed", (t) => {
    const baseline = `
export interface Ctx { users: { get(): string; search?(): string }; slots: string }
export type Runtime = Omit<Ctx, "slots">;
export interface Definition { start: (runtime: Runtime) => void }
export declare enum Kind { A = "a", B = "b" }
`;
    const current = baseline.replace("; search?(): string", "").replace('A = "a", ', "");
    const { removals, changes } = compare(t, baseline, current);
    assert.deepEqual(
      removals.map(({ path }) => path),
      ["Ctx.users.search", "Kind.A"],
    );
    assert.deepEqual([...changes.keys()], []);
  });

  it("drops a removed object once when its members are removed elsewhere", (t) => {
    const declarations = (users: string, all: string): string => `
interface Users { nested: { id: string; name: string } }
export interface First { ${users} }
export interface Second { users: ${all} }
export {};
`;
    const { removals, changes } = compare(
      t,
      declarations("users: Users", "Users"),
      declarations("users: {}", "{ nested: { id: string } }"),
    );
    assert.deepEqual(
      removals.map(({ path }) => path),
      ["First.users.nested", "Second.users.nested.name"],
    );
    assert.deepEqual([...changes.keys()], []);
  });

  it("fails a removed index signature", (t) => {
    const labels = (signature: string): string =>
      `export type Labels = { title: string; ${signature} };\n`;
    assert.deepEqual(failingExports(t, labels("[key: string]: string"), labels("")), ["Labels"]);
  });
});

describe("literal members", () => {
  const slots = (ids: string): string =>
    `export declare const SLOTS: readonly [${ids}];\nexport type Slot = (typeof SLOTS)[number];\n`;

  it("passes an added member, also when the baseline has a single literal", (t) => {
    assert.deepEqual(failingExports(t, slots('"header"'), slots('"header", "footer"')), []);
    assert.deepEqual(
      failingExports(
        t,
        'export type M = "GET" | "POST";\n',
        'export type M = "GET" | "HEAD" | "POST";\n',
      ),
      [],
    );
  });

  it("fails a removed member", (t) => {
    assert.deepEqual(failingExports(t, slots('"header", "footer"'), slots('"header"')), [
      "SLOTS",
      "Slot",
    ]);
    assert.deepEqual(
      failingExports(t, 'export type M = "GET" | "PATCH";\n', 'export type M = "GET";\n'),
      ["M"],
    );
  });
});

describe("classes and enums", () => {
  const client = (constructor: string, members: string): string =>
    `export declare class Client { static create(): Client; constructor(${constructor}); ${members} }\n`;

  it("compares the constructor, the statics and the instance", (t) => {
    const baseline = client("url: string", "url: string; code?: string");
    assert.deepEqual(failingExports(t, baseline, baseline), []);
    for (const current of [
      client("url: string, token: string", "url: string; code?: string"),
      client("url: string", "code?: string"),
      client("url: string", "url: string"),
      baseline.replace("static create(): Client;", ""),
    ]) {
      assert.deepEqual(failingExports(t, baseline, current), ["Client"]);
    }
  });

  it("fails a removed enum member", (t) => {
    const baseline = 'export declare enum Kind { A = "a", B = "b" }\n';
    const more = 'export declare enum Kind { A = "a", B = "b", C = "c" }\n';
    assert.deepEqual(failingExports(t, baseline, baseline), []);
    assert.deepEqual(failingExports(t, more, baseline), ["Kind"]);
  });
});

describe("generic exports", () => {
  const files = (props: string): Record<string, string> => ({
    "index.d.ts": `
export type { SlotId, SlotProps, SlotComponent, Renderer, Catalog } from "./types.js";
export type { CatalogKey, I18n } from "./i18n.js";
`,
    "types.d.ts": `
import type { Component, Ref } from "ui";
export type SlotId = "header";
export interface SlotProps { header: { roomId: string } }
type PropsOf<C> = C extends (props: infer P) => unknown ? P : ${props};
export type SlotComponent<S extends SlotId, C extends Component = Component> = SlotProps[S] extends PropsOf<C> ? C : never;
export interface Renderer<C extends Component = Component> { kind: string; component: SlotComponent<SlotId, C>; current: Ref<C> }
export interface Catalog { readonly [key: string]: string | Catalog }
export {};
`,
    "i18n.d.ts": `
import type { Catalog } from "./types.js";
export type CatalogKey<C> = string extends keyof C ? string : { [K in keyof C & string]: C[K] extends string ? K : C[K] extends object ? \`\${K}.\${CatalogKey<C[K]>}\` : never }[keyof C & string];
export interface I18n<T extends Catalog, K extends keyof T = keyof T> { t: (key: CatalogKey<T>) => K }
`,
  });

  it("passes unchanged constraints and conditional helpers", (t) => {
    assert.deepEqual(failingExports(t, files("never"), files("never")), []);
  });

  it("fails the exports that use a changed helper type", (t) => {
    assert.deepEqual(failingExports(t, files("never"), files("unknown")), [
      "Renderer",
      "SlotComponent",
    ]);
  });

  it("fails a new required type parameter", (t) => {
    assert.deepEqual(
      failingExports(
        t,
        "export interface Box<T> { value: T }\n",
        "export interface Box<T, U> { value: T; other?: U }\n",
      ),
      ["Box"],
    );
  });

  it("names the right export after a constraint that spans lines", (t) => {
    const box = "export interface Box<T extends {\n  id: string;\n}> { value: T }\n";
    assert.deepEqual(
      failingExports(
        t,
        `${box}export interface Last { a: string; b: string }\n`,
        `${box}export interface Last { a: string }\n`,
      ),
      ["Last"],
    );
  });

  it("reports a constraint that names an unexported type", (t) => {
    const declarations =
      "interface Hidden { a: string }\nexport interface Box<T extends Hidden> { value: T }\nexport {};\n";
    assert.throws(
      () => failingExports(t, declarations, declarations),
      /cannot compare Box: .* uses Hidden/,
    );
  });
});

describe("unique symbols", () => {
  const branded = (name: string): string => `
declare const ${name}: unique symbol;
export declare const CONTEXT_KEY: unique symbol;
export declare class HttpError extends Error { readonly [${name}] = true; status: number }
export declare function isHttpError(value: unknown): value is HttpError;
export {};
`;

  it("passes an unchanged brand", (t) => {
    assert.deepEqual(failingExports(t, branded("BRAND"), branded("BRAND")), []);
  });

  it("fails a replaced brand", (t) => {
    assert.deepEqual(failingExports(t, branded("BRAND"), branded("OTHER")), [
      "HttpError",
      "isHttpError",
    ]);
  });
});

describe("unusable input", () => {
  const declarations = "export type A = string;\n";

  it("requires strictFunctionTypes", (t) => {
    assert.throws(
      () =>
        check(t, {
          baseline: declarations,
          current: declarations,
          compilerOptions: { strictFunctionTypes: false },
        }),
      /compiles without strictFunctionTypes/,
    );
  });

  it("reports an import that does not resolve instead of comparing any", (t) => {
    const broken = 'export type { A } from "missing";\n';
    assert.throws(
      () => check(t, { baseline: declarations, current: broken }),
      /cannot resolve "missing" from .*dist\/index\.d\.ts/,
    );
  });

  it("rejects a namespace export", (t) => {
    const namespace = "export declare namespace Api { type A = string }\n";
    assert.throws(
      () => failingExports(t, namespace, namespace),
      /Api is a namespace export, which is not supported/,
    );
  });

  it("reports a package without a baseline", (t) => {
    assert.throws(
      () => check(t, { baseline: {}, current: declarations }),
      /@x\/sdk has no baseline/,
    );
  });
});
