import assert from "node:assert/strict";
import { join } from "node:path";
import { describe, it, type TestContext } from "node:test";

import ts from "typescript";

import { findRemovals, type Removal } from "../src/removals.js";

import { writeSdk, type FixtureSdk } from "./fixture-sdk.js";

function removals(
  t: TestContext,
  baseline: FixtureSdk["baseline"],
  current: FixtureSdk["current"],
): Removal[] {
  const dir = writeSdk(t, { baseline, current });
  const baselineEntry = join(dir, "api-baseline/types/index.d.ts");
  const currentEntry = join(dir, "dist/index.d.ts");
  const program = ts.createProgram([baselineEntry, currentEntry], {
    module: ts.ModuleKind.NodeNext,
    strict: true,
    types: [],
  });
  return findRemovals(program, baselineEntry, currentEntry);
}

function paths(...args: Parameters<typeof removals>): string[] {
  return removals(...args)
    .map(({ path }) => path)
    .sort();
}

function versions(...args: Parameters<typeof removals>): Record<string, string | undefined> {
  return Object.fromEntries(
    removals(...args).map(({ path, deprecatedSince }) => [path, deprecatedSince]),
  );
}

const APP = `
export interface User { id: string; name?: string }
export interface AppCtx {
  readonly users: { get: (id: string) => Promise<User | null>; search: (query: string) => User[] };
  readonly embeds: { create(input: { roomId: string; ref?: string }): Promise<{ id: string; url?: string }> };
}
export declare function escapeText(text: string): string;
`;

function without(text: string, part: string): string {
  assert.equal(text.split(part).length, 2, `"${part}" must occur once`);
  return text.replace(part, "");
}

describe("findRemovals", () => {
  it("finds nothing in an unchanged package", (t) => {
    assert.deepEqual(paths(t, APP, APP), []);
  });

  it("finds removed exports, fields and methods at any depth", (t) => {
    for (const [part, path] of [
      ["export declare function escapeText(text: string): string;", "escapeText"],
      ["; name?: string", "User.name"],
      ["; search: (query: string) => User[]", "AppCtx.users.search"],
      ["; ref?: string", "AppCtx.embeds.create(input).ref"],
      ["; url?: string", "AppCtx.embeds.create().url"],
    ] as const) {
      assert.deepEqual(paths(t, APP, without(APP, part)), [path]);
    }
  });

  it("finds a removed member behind Omit", (t) => {
    const runtime = (members: string): string => `
interface Ctx { slots: string; ${members} }
export type RuntimeCtx = Omit<Ctx, "slots"> & { locale: string };
export {};
`;
    assert.deepEqual(paths(t, runtime("id: string; api?: string"), runtime("id: string")), [
      "RuntimeCtx.api",
    ]);
  });

  it("finds a removed field of an object inferred through a mapped type", (t) => {
    const user = (fields: string): string => `
interface Text { output: string }
type Infer<S> = { -readonly [K in keyof S]: S[K] extends { output: infer O } ? O : never };
declare const UserSchema: { ${fields} };
export type User = Infer<typeof UserSchema>;
export interface Page { items: User[] }
export {};
`;
    assert.deepEqual(paths(t, user("id: Text; email: Text"), user("id: Text")), ["User.email"]);
  });

  it("finds removed static members, constructor options and enum members", (t) => {
    const declarations = (statics: string, options: string, kinds: string): string => `
export declare class Client { ${statics} constructor(options: { url: string; ${options} }); url: string }
export declare enum Kind { A = "a", ${kinds} }
`;
    assert.deepEqual(
      paths(
        t,
        declarations("static create(): Client;", "token?: string", 'B = "b"'),
        declarations("", "", ""),
      ),
      ["Client(options).token", "Client.create", "Kind.B"],
    );
  });

  it("quotes a name that is not an identifier", (t) => {
    const slots = (fields: string): string => `export interface Slots { ${fields} }\n`;
    assert.deepEqual(paths(t, slots('"room.header": string; a: string'), slots("a: string")), [
      'Slots["room.header"]',
    ]);
  });
});

describe("where a removal is reported", () => {
  const room = (fields: string): string => `export interface Room { id: string; ${fields} }\n`;

  it("names only the export that declares the member", (t) => {
    const users = `
export type Card = Omit<Room, "id"> & { title: string };
export interface Page { items: readonly Room[]; first?: Room; load(room: Room): Promise<Room> }
export interface TeamRoom extends Room { team: string }
`;
    assert.deepEqual(paths(t, users + room("name: string"), users + room("")), ["Room.name"]);
  });

  it("follows a field that now refers to another type", (t) => {
    const ctx = (type: string): string =>
      `${room("name: string")}export interface Small { id: string }\nexport interface Ctx { room: ${type} }\n`;
    assert.deepEqual(paths(t, ctx("Room"), ctx("Small")), ["Ctx.room.name"]);
  });

  it("follows the type arguments of a library type behind an alias", (t) => {
    const ctx = (rooms: string, fields: string): string =>
      `type ById<T> = Map<string, T>;\nexport interface Ctx { rooms: ${rooms}<${fields}> }\nexport {};\n`;
    assert.deepEqual(
      paths(t, ctx("ById", "{ id: string; name?: string }"), ctx("Map", "string, { id: string }")),
      ["Ctx.rooms.name"],
    );
  });

  it("follows the type arguments of an exported generic type", (t) => {
    const box = (fields: string): string =>
      `export interface Box<T> { value: T }\nexport interface Ctx { box: Box<{ id: string; ${fields} }> }\n`;
    assert.deepEqual(paths(t, box("name?: string"), box("")), ["Ctx.box.name"]);
  });
});

describe("differences that are not removals", () => {
  const passes = (t: TestContext, baseline: string, current: string): void => {
    assert.deepEqual(paths(t, baseline, current), []);
  };

  it("ignores a unique symbol brand and private members", (t) => {
    const branded = (name: string): string => `
declare const ${name}: unique symbol;
export declare class HttpError extends Error { #private; private cache; readonly [${name}] = true; status: number }
export {};
`;
    passes(t, branded("BRAND"), branded("BRAND"));
    passes(t, branded("BRAND"), branded("OTHER"));
    passes(t, branded("BRAND"), without(branded("BRAND"), " private cache;"));
  });

  it("ends on recursive types", (t) => {
    const tree = (fields: string): string => `
interface Node { parent: Node | null; children: Node[]; ${fields} }
export interface Tree { root: Node }
export interface Catalog { readonly [key: string]: string | Catalog }
export {};
`;
    passes(t, tree("label?: string"), tree("label?: string"));
    assert.deepEqual(paths(t, tree("label?: string"), tree("")), ["Tree.root.label"]);
  });

  it("accepts an inline type moved to a named interface", (t) => {
    passes(
      t,
      "export interface Ctx { routes: { add(path: string): void } }\n",
      "interface Routes { add(path: string): void }\nexport interface Ctx { routes: Routes }\nexport {};\n",
    );
  });

  it("accepts a type that became a union in which one member has the field", (t) => {
    passes(
      t,
      "export interface Ctx { target: { id: string } }\n",
      "export interface Ctx { target: { id: string } | { key: string } | null }\n",
    );
  });

  it("leaves changed library types and removed parameters to the assertions", (t) => {
    passes(
      t,
      "export interface Ctx { ids: string[]; at: Date; load(id: string, page: { size: number }): Promise<string> }\n",
      "export interface Ctx { ids: readonly string[]; at: string; load(id: string): string }\n",
    );
  });

  it("accepts a parameter that takes more than before", (t) => {
    passes(
      t,
      "export declare function log(data: { id: string }): void;\nexport declare function add(item: { id: string }): void;\n",
      "export declare function log(data: unknown): void;\nexport declare function add<T extends { id: string }>(...items: T[]): void;\n",
    );
  });
});

describe("deprecated version of a removal", () => {
  it("reads the tag of an export, a field and a method", (t) => {
    const baseline = `
/** @deprecated 0.3.0 */
export declare const LIMIT: number;
export interface Ctx {
  /** Finds users. @deprecated is described below. */
  find: string;
  /**
   * Searches users.
   *
   * @deprecated 0.4.0 Use {@link Ctx.find}.
   */
  search(query: string): string;
  /** @deprecated 0.4 */
  short: string;
  /** @deprecated Use find. */
  bare: string;
  plain: string;
  id: string;
}
`;
    assert.deepEqual(versions(t, baseline, "export interface Ctx { id: string }\n"), {
      LIMIT: "0.3.0",
      "Ctx.find": undefined,
      "Ctx.search": "0.4.0",
      "Ctx.short": undefined,
      "Ctx.bare": undefined,
      "Ctx.plain": undefined,
    });
  });

  it("reads the tag through Omit", (t) => {
    const ctx = (api: string): string =>
      `interface Ctx { id: string; slots: string; ${api} }\nexport type Runtime = Omit<Ctx, "slots">;\nexport {};\n`;
    assert.deepEqual(versions(t, ctx("\n/** @deprecated 0.4.0 */\napi: string"), ctx("")), {
      "Runtime.api": "0.4.0",
    });
  });

  it("reads the tag of an export specifier and of the declaration behind it", (t) => {
    const files = {
      "index.d.ts": `
export {
  /** @deprecated 0.5.0 Use b. */
  a,
  b,
  c as d,
} from "./values.js";
export declare const kept: string;
`,
      "values.d.ts": `
export declare const a: string;
export declare const b: string;
/** @deprecated 0.4.0 */
export declare const c: string;
`,
    };
    assert.deepEqual(versions(t, files, "export declare const kept: string;\n"), {
      a: "0.5.0",
      b: undefined,
      d: "0.4.0",
    });
  });

  it("needs the tag on every overload and names the highest version", (t) => {
    const overloads = (first: string, second: string): string => `
${first}
export declare function on(name: string): void;
${second}
export declare function on(name: string, target: string): void;
export declare const kept: string;
`;
    const current = "export declare const kept: string;\n";
    const older = "/** @deprecated 0.9.0 */";
    assert.deepEqual(versions(t, overloads(older, ""), current), { on: undefined });
    assert.deepEqual(versions(t, overloads(older, "/** @deprecated 0.10.0 */"), current), {
      on: "0.10.0",
    });
  });

  it("does not take the tag of an object that is still there", (t) => {
    const ctx = (search: string): string =>
      `export interface Ctx {\n/** @deprecated 0.4.0 */\nusers: { get(): string; ${search} } }\n`;
    assert.deepEqual(versions(t, ctx("search(): string"), ctx("")), {
      "Ctx.users.search": undefined,
    });
  });
});
