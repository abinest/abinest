import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { ref } from "vue";

import {
  createSetupRegistrations,
  createSlotRegistry,
} from "../../src/lib/panel-plugin-registry.ts";

const ctx = (pluginId: string) => ({
  pluginId,
  version: "1.0.0",
  api: {} as never,
  t: (key: string) => key,
  locale: ref("en"),
});
const comp = (name: string) => ({ name });

describe("createSetupRegistrations", () => {
  it("returns buffered registrations on finish", () => {
    const reg = createSetupRegistrations("hello");
    reg.slots.register("room.header.actions", comp("A"));
    assert.equal(reg.finish()?.slots.length, 1);
  });

  it("discards everything when a slot id is unknown", () => {
    const reg = createSetupRegistrations("hello");
    reg.slots.register("room.header.actions", comp("A"));
    assert.throws(() => reg.slots.register("nope", comp("B")));
    assert.equal(reg.finish(), null);
  });

  it("throws on register after finish", () => {
    const reg = createSetupRegistrations("hello");
    reg.finish();
    assert.throws(() => reg.slots.register("room.header.actions", comp("A")));
  });
});

const action = (over: Record<string, unknown> = {}) =>
  ({
    id: "create-poll",
    label: "composer.label",
    icon: comp("Icon"),
    roomKinds: ["CHAT", "GROUP"],
    dialog: { title: "composer.title", component: comp("Dialog") },
    ...over,
  }) as never;

describe("createSetupRegistrations composer, embeds and i18n", () => {
  it("returns valid registrations in one bundle", () => {
    const reg = createSetupRegistrations("poll");
    reg.composer.registerAction(action());
    reg.embeds.registerRenderer({ kind: "poll", component: comp("Card") } as never);
    reg.i18n.register({
      en: { composer: { label: "Poll" } },
      tr: { composer: { label: "Anket" } },
    });
    const bundle = reg.finish();
    assert.ok(bundle);
    assert.equal(bundle.actions.length, 1);
    assert.equal(bundle.renderers.length, 1);
    assert.deepEqual(Object.keys(bundle.catalogs ?? {}), ["en", "tr"]);
  });

  const invalidActions: [string, Record<string, unknown>][] = [
    ["an uppercase id", { id: "Create" }],
    ["an empty id", { id: "" }],
    ["an id over 64 characters", { id: "a".repeat(65) }],
    ["a double hyphen id", { id: "a--b" }],
    ["no room kinds", { roomKinds: [] }],
    ["a room kind that cannot host embeds", { roomKinds: ["PRIVATE"] }],
    ["duplicate room kinds", { roomKinds: ["CHAT", "CHAT"] }],
    ["a blank label", { label: " " }],
    ["a missing dialog title", { dialog: { component: comp("D") } }],
  ];
  for (const [name, over] of invalidActions) {
    it(`discards everything for ${name}`, () => {
      const reg = createSetupRegistrations("poll");
      reg.slots.register("room.header.actions", comp("A"));
      assert.throws(() => reg.composer.registerAction(action(over)));
      assert.equal(reg.finish(), null);
    });
  }

  it("rejects a duplicate action id", () => {
    const reg = createSetupRegistrations("poll");
    reg.composer.registerAction(action());
    assert.throws(() => reg.composer.registerAction(action()));
    assert.equal(reg.finish(), null);
  });

  for (const kind of ["Poll", "", "1poll", "a".repeat(33), "po ll"]) {
    it(`rejects the embed kind "${kind}"`, () => {
      const reg = createSetupRegistrations("poll");
      assert.throws(() => reg.embeds.registerRenderer({ kind, component: comp("C") } as never));
      assert.equal(reg.finish(), null);
    });
  }

  it("rejects a duplicate embed kind", () => {
    const reg = createSetupRegistrations("poll");
    reg.embeds.registerRenderer({ kind: "poll", component: comp("C") } as never);
    assert.throws(() =>
      reg.embeds.registerRenderer({ kind: "poll", component: comp("D") } as never),
    );
    assert.equal(reg.finish(), null);
  });

  it("rejects catalogs without en, with non-string leaves, or registered twice", () => {
    const missingEn = createSetupRegistrations("poll");
    assert.throws(() => missingEn.i18n.register({ tr: { a: "b" } } as never));
    assert.equal(missingEn.finish(), null);

    const badLeaf = createSetupRegistrations("poll");
    assert.throws(() => badLeaf.i18n.register({ en: { a: 1 } } as never));
    assert.equal(badLeaf.finish(), null);

    const twice = createSetupRegistrations("poll");
    twice.i18n.register({ en: { a: "b" } });
    assert.throws(() => twice.i18n.register({ en: { a: "c" } }));
    assert.equal(twice.finish(), null);
  });

  it("throws on late registration of each kind", () => {
    const reg = createSetupRegistrations("poll");
    reg.finish();
    assert.throws(() => reg.composer.registerAction(action()));
    assert.throws(() =>
      reg.embeds.registerRenderer({ kind: "poll", component: comp("C") } as never),
    );
    assert.throws(() => reg.i18n.register({ en: { a: "b" } }));
  });
});

describe("createSlotRegistry", () => {
  it("orders entries by pluginId and replaces a plugin's earlier entries", () => {
    const registry = createSlotRegistry();
    registry.commit("zeta", [{ slot: "room.header.actions", component: comp("Z") }], ctx("zeta"));
    registry.commit("alpha", [{ slot: "room.header.actions", component: comp("A") }], ctx("alpha"));
    assert.deepEqual(
      registry.entriesFor("room.header.actions").map((e) => e.pluginId),
      ["alpha", "zeta"],
    );
    registry.commit(
      "alpha",
      [{ slot: "room.header.actions", component: comp("A2") }],
      ctx("alpha"),
    );
    assert.equal(registry.entriesFor("room.header.actions").length, 2);
  });

  it("is empty for a slot nothing registered into", () => {
    assert.deepEqual(createSlotRegistry().entriesFor("room.header.actions"), []);
  });
});
