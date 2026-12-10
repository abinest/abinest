import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { ref } from "vue";
import { createI18n } from "vue-i18n";

import {
  createSetupRegistrations,
  createSlotRegistry,
  type SetupBundle,
  type SlotRegistration,
} from "../../src/lib/panel-plugin-registry.ts";

const ctx = (pluginId: string) => ({
  pluginId,
  version: "1.0.0",
  api: {} as never,
  realtime: {} as never,
  t: (key: string) => key,
  locale: ref("en"),
  me: () => null,
  avatarUrl: () => null,
  navigation: {} as never,
});
const comp = (name: string) => ({ name });
const bundle = (slots: SlotRegistration[] = [], extra: Partial<SetupBundle> = {}): SetupBundle => ({
  slots,
  actions: [],
  renderers: [],
  roomRenderers: [],
  catalogs: null,
  ...extra,
});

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
    onActivate: () => undefined,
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
    ["an id starting with a digit", { id: "1poll" }],
    ["an id over 64 characters", { id: "a".repeat(65) }],
    ["a double hyphen id", { id: "a--b" }],
    ["no room kinds", { roomKinds: [] }],
    ["a room kind that cannot host embeds", { roomKinds: ["PRIVATE"] }],
    ["duplicate room kinds", { roomKinds: ["CHAT", "CHAT"] }],
    ["a blank label", { label: " " }],
    ["a missing handler", { onActivate: undefined }],
    ["a handler that is not a function", { onActivate: "open" }],
    ["a missing icon", { icon: undefined }],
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
    registry.commit(
      "zeta",
      bundle([{ slot: "room.header.actions", component: comp("Z") }]),
      ctx("zeta"),
    );
    registry.commit(
      "alpha",
      bundle([{ slot: "room.header.actions", component: comp("A") }]),
      ctx("alpha"),
    );
    assert.deepEqual(
      registry.entriesFor("room.header.actions").map((e) => e.pluginId),
      ["alpha", "zeta"],
    );
    registry.commit(
      "alpha",
      bundle([{ slot: "room.header.actions", component: comp("A2") }]),
      ctx("alpha"),
    );
    assert.equal(registry.entriesFor("room.header.actions").length, 2);
  });

  it("is empty for a slot nothing registered into", () => {
    assert.deepEqual(createSlotRegistry().entriesFor("room.header.actions"), []);
  });
});

describe("createSlotRegistry composer actions and renderers", () => {
  const act = (id: string) => ({ id }) as never;
  const rend = (kind: string) => ({ kind, component: comp(kind) }) as never;

  it("orders actions by pluginId, then registration order, and replaces on recommit", () => {
    const registry = createSlotRegistry();
    registry.commit("zeta", bundle([], { actions: [act("z1")] }), ctx("zeta"));
    registry.commit("alpha", bundle([], { actions: [act("a1"), act("a2")] }), ctx("alpha"));
    const ids = () => registry.composerActions().map((e) => `${e.pluginId}/${e.action.id}`);
    assert.deepEqual(ids(), ["alpha/a1", "alpha/a2", "zeta/z1"]);
    registry.commit("alpha", bundle([], { actions: [act("a3")] }), ctx("alpha"));
    assert.deepEqual(ids(), ["alpha/a3", "zeta/z1"]);
  });

  it("keys renderers by plugin and kind", () => {
    const registry = createSlotRegistry();
    registry.commit("one", bundle([], { renderers: [rend("poll")] }), ctx("one"));
    registry.commit("two", bundle([], { renderers: [rend("poll")] }), ctx("two"));
    assert.equal(registry.rendererFor("one", "poll")?.pluginId, "one");
    assert.equal(registry.rendererFor("two", "poll")?.pluginId, "two");
    assert.equal(registry.rendererFor("one", "other"), undefined);
    assert.equal(registry.rendererFor("three", "poll"), undefined);
  });
});

describe("createSlotRegistry catalogs", () => {
  function target() {
    const i18n = createI18n({
      legacy: false,
      locale: "en",
      messages: {
        en: { errors: { NOT_FOUND: "Not found" } },
        tr: { errors: { NOT_FOUND: "Yok" } },
      },
    });
    return {
      i18n,
      target: {
        locales: ["en", "tr"],
        mergeLocaleMessage: (locale: string, messages: Record<string, unknown>) =>
          i18n.global.mergeLocaleMessage(locale, messages),
      },
    };
  }

  it("merges catalogs under plugins.<pluginId> without touching host keys", () => {
    const { i18n, target: t } = target();
    const registry = createSlotRegistry(t);
    registry.commit(
      "poll",
      bundle([], {
        catalogs: {
          en: { errors: { NOT_FOUND: "Plugin text" }, title: "Poll" },
          tr: { title: "Anket" },
        },
      }),
      ctx("poll"),
    );
    const { t: tr } = i18n.global;
    assert.equal(tr("errors.NOT_FOUND"), "Not found");
    assert.equal(tr("plugins.poll.errors.NOT_FOUND"), "Plugin text");
    assert.equal(tr("plugins.poll.title"), "Poll");
    assert.equal(i18n.global.getLocaleMessage("tr").errors.NOT_FOUND, "Yok");
    const trMessages: { plugins?: { poll?: { title?: string } } } =
      i18n.global.getLocaleMessage("tr");
    assert.equal(trMessages.plugins?.poll?.title, "Anket");
  });

  it("ignores locales the panel does not support", () => {
    const { i18n, target: t } = target();
    const registry = createSlotRegistry(t);
    registry.commit(
      "poll",
      bundle([], { catalogs: { en: { a: "A" }, de: { a: "D" } } }),
      ctx("poll"),
    );
    assert.deepEqual(Object.keys(i18n.global.messages.value).sort(), ["en", "tr"]);
  });

  it("works with a target bound after construction", () => {
    const { i18n, target: t } = target();
    const registry = createSlotRegistry();
    registry.bindCatalogTarget(t);
    registry.commit("poll", bundle([], { catalogs: { en: { a: "A" } } }), ctx("poll"));
    assert.equal(i18n.global.t("plugins.poll.a"), "A");
  });
});

const roomRenderer = (over: Record<string, unknown> = {}) =>
  ({
    type: "board",
    label: "room.board",
    icon: comp("Icon"),
    component: comp("Board"),
    ...over,
  }) as never;

const roomCatalogs = { en: { room: { board: "Board" } } };

describe("room renderers", () => {
  function setup(pluginId: string) {
    const reg = createSetupRegistrations(pluginId);
    reg.slots.register("room.header.actions", comp("Header"));
    return reg;
  }

  it("commits a renderer whose catalog is registered after it", () => {
    const registry = createSlotRegistry();
    const reg = setup("board-plugin");
    reg.rooms.registerRenderer(roomRenderer());
    reg.i18n.register(roomCatalogs);
    const finished = reg.finish();
    assert.ok(finished);
    registry.commit("board-plugin", finished, ctx("board-plugin"));
    assert.equal(registry.roomRendererFor("board-plugin", "board")?.renderer.label, "room.board");
    assert.equal(registry.roomRendererFor("board-plugin", "other"), undefined);
  });

  const invalid: [string, Record<string, unknown>][] = [
    ["an invalid type", { type: "Board" }],
    ["an empty label", { label: "" }],
    ["a missing icon", { icon: undefined }],
    ["a missing component", { component: undefined }],
  ];
  for (const [name, over] of invalid) {
    it(`discards the header slot too for ${name}`, () => {
      const reg = setup("board-plugin");
      reg.i18n.register(roomCatalogs);
      assert.throws(() => reg.rooms.registerRenderer(roomRenderer(over)));
      assert.equal(reg.finish(), null);
    });
  }

  it("discards everything for a duplicate type", () => {
    const reg = setup("board-plugin");
    reg.i18n.register(roomCatalogs);
    reg.rooms.registerRenderer(roomRenderer());
    assert.throws(() => reg.rooms.registerRenderer(roomRenderer()));
    assert.equal(reg.finish(), null);
  });

  for (const label of ["room.missing", "room", "constructor"]) {
    it(`discards everything for the label "${label}" that is not a catalog key`, (t) => {
      t.mock.method(console, "error", () => undefined);
      const reg = setup("board-plugin");
      reg.i18n.register(roomCatalogs);
      reg.rooms.registerRenderer(roomRenderer({ label }));
      assert.equal(reg.finish(), null);
    });
  }

  it("keeps one renderer per plugin for the same type", () => {
    const registry = createSlotRegistry();
    for (const pluginId of ["board-plugin", "kanban-plugin"]) {
      const reg = setup(pluginId);
      reg.rooms.registerRenderer(roomRenderer({ component: comp(pluginId) }));
      reg.i18n.register(roomCatalogs);
      const finished = reg.finish();
      assert.ok(finished);
      registry.commit(pluginId, finished, ctx(pluginId));
    }
    assert.equal(registry.roomRendererFor("board-plugin", "board")?.id, "board-plugin/board");
    assert.equal(registry.roomRendererFor("kanban-plugin", "board")?.id, "kanban-plugin/board");
    assert.deepEqual(
      registry.roomRendererFor("board-plugin", "board")?.renderer.component,
      comp("board-plugin"),
    );
    assert.deepEqual(
      registry.roomRendererFor("kanban-plugin", "board")?.renderer.component,
      comp("kanban-plugin"),
    );
  });

  it("throws on late registration", () => {
    const reg = createSetupRegistrations("board-plugin");
    reg.finish();
    assert.throws(() => reg.rooms.registerRenderer(roomRenderer()));
  });
});
