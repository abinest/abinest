import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { computed, shallowRef } from "vue";
import { createI18n } from "vue-i18n";

import {
  loadPanelPlugins,
  type PanelPluginLoaderDeps,
  type PluginI18nSource,
} from "../../src/lib/panel-plugin-loader.ts";
import {
  createSetupRegistrations,
  createSlotRegistry,
} from "../../src/lib/panel-plugin-registry.ts";
import { createPluginRealtimeHub } from "../../src/lib/plugin-realtime.ts";

import type { PluginUiEntry } from "@abinest/contracts";
import type { PanelUser } from "@abinest/plugin-sdk-panel";

const entry = (pluginId: string): PluginUiEntry => ({
  pluginId,
  version: "1.0.0",
  script: `/s/${pluginId}.js`,
  style: null,
});

type TestLocale = "en" | "tr";
const asLocale = (locale: string): TestLocale => (locale === "tr" ? "tr" : "en");

const panelUser = (id: string): PanelUser => ({
  id,
  email: `${id}@example.com`,
  name: id,
  avatarUpdatedAt: null,
  role: "USER",
});

function fakeI18n() {
  const i18n = createI18n({
    legacy: false,
    locale: "en",
    fallbackLocale: "en",
    messages: { en: {}, tr: {} },
  });
  const source: PluginI18nSource = {
    locale: i18n.global.locale,
    has: (key, locale) => i18n.global.te(key, asLocale(locale)),
    translate: (key, values, locale) => i18n.global.t(key, values, { locale: asLocale(locale) }),
  };
  return {
    source,
    target: {
      locales: ["en", "tr"],
      mergeLocaleMessage: (locale: string, messages: Record<string, unknown>) =>
        i18n.global.mergeLocaleMessage(asLocale(locale), messages),
    },
    setLocale: (locale: string) => {
      i18n.global.locale.value = asLocale(locale);
    },
  };
}

function harness(
  entries: PluginUiEntry[],
  modules: Record<string, unknown>,
  overrides: Partial<PanelPluginLoaderDeps> = {},
) {
  const i18n = fakeI18n();
  const registry = createSlotRegistry(i18n.target);
  const logs: string[] = [];
  const styles: string[] = [];
  const deps: PanelPluginLoaderDeps = {
    list: async () => entries,
    prepareHost: async () => undefined,
    attachStyle: async (url) => {
      styles.push(url);
    },
    importScript: async (url) => {
      const mod = modules[url];
      if (mod instanceof Error) {
        throw mod;
      }
      return mod;
    },
    createApi: () => ({}) as never,
    createRealtime: () => ({}) as never,
    currentUser: () => null,
    avatarUrl: () => null,
    openRoom: () => undefined,
    createRegistrations: createSetupRegistrations,
    registry,
    i18n: i18n.source,
    log: (message) => logs.push(message),
    ...overrides,
  };
  return { deps, registry, logs, styles, setLocale: i18n.setLocale };
}

const ids = (registry: ReturnType<typeof createSlotRegistry>) =>
  registry.entriesFor("room.header.actions").map((e) => e.pluginId);

describe("loadPanelPlugins", () => {
  it("commits registrations after setup and attaches the stylesheet first", async () => {
    const h = harness([{ ...entry("hello"), style: "/s/hello.css" }], {
      "/s/hello.js": {
        default: {
          setup: (ctx: { slots: { register(s: string, c: unknown): void } }) => {
            ctx.slots.register("room.header.actions", {});
          },
        },
      },
    });
    await loadPanelPlugins(h.deps);
    assert.deepEqual(ids(h.registry), ["hello"]);
    assert.deepEqual(h.styles, ["/s/hello.css"]);
  });

  it("skips an entry without a setup function and still loads the others", async () => {
    const h = harness([entry("bad"), entry("good")], {
      "/s/bad.js": { default: {} },
      "/s/good.js": {
        default: {
          setup: (ctx: { slots: { register(s: string, c: unknown): void } }) =>
            ctx.slots.register("room.header.actions", {}),
        },
      },
    });
    await loadPanelPlugins(h.deps);
    assert.deepEqual(ids(h.registry), ["good"]);
    assert.equal(h.logs.length, 1);
  });

  it("keeps nothing when setup throws after registering", async () => {
    const h = harness([entry("a"), entry("b")], {
      "/s/a.js": {
        default: {
          setup: (ctx: { slots: { register(s: string, c: unknown): void } }) => {
            ctx.slots.register("room.header.actions", {});
            throw new Error("boom");
          },
        },
      },
      "/s/b.js": {
        default: {
          setup: (ctx: { slots: { register(s: string, c: unknown): void } }) =>
            ctx.slots.register("room.header.actions", {}),
        },
      },
    });
    await loadPanelPlugins(h.deps);
    assert.deepEqual(ids(h.registry), ["b"]);
  });

  it("times out a setup that never settles and rejects its late registrations", async () => {
    let late: (() => void) | undefined;
    const h = harness(
      [entry("slow")],
      {
        "/s/slow.js": {
          default: {
            setup: (ctx: { slots: { register(s: string, c: unknown): void } }) =>
              new Promise<void>(() => {
                late = () => ctx.slots.register("room.header.actions", {});
              }),
          },
        },
      },
      { setupTimeoutMs: 20 },
    );
    await loadPanelPlugins(h.deps);
    assert.deepEqual(ids(h.registry), []);
    assert.equal(h.logs.length, 1);
    assert.throws(() => late?.());
  });

  it("skips a plugin whose script fails to import", async () => {
    const h = harness([entry("gone")], { "/s/gone.js": new Error("404") });
    await loadPanelPlugins(h.deps);
    assert.deepEqual(ids(h.registry), []);
    assert.equal(h.logs.length, 1);
  });

  it("logs and registers nothing when the list request fails", async () => {
    const h = harness(
      [],
      {},
      {
        list: async () => {
          throw new Error("500");
        },
      },
    );
    await loadPanelPlugins(h.deps);
    assert.equal(h.logs.length, 1);
  });

  it("does not prepare the host when nothing is listed", async () => {
    let prepared = false;
    const h = harness(
      [],
      {},
      {
        prepareHost: async () => {
          prepared = true;
        },
      },
    );
    await loadPanelPlugins(h.deps);
    assert.equal(prepared, false);
  });
});

describe("plugin runtime context", () => {
  const withCatalog = (catalogs: Record<string, Record<string, unknown>>) => ({
    default: {
      setup: (ctx: {
        slots: { register(s: string, c: unknown): void };
        i18n: { register(c: unknown): void };
      }) => {
        ctx.slots.register("room.header.actions", {});
        ctx.i18n.register(catalogs);
      },
    },
  });

  it("resolves the same relative key to each plugin's own text and follows the locale", async () => {
    const h = harness([entry("alpha"), entry("beta")], {
      "/s/alpha.js": withCatalog({ en: { title: "Alpha poll" }, tr: { title: "Alfa anket" } }),
      "/s/beta.js": withCatalog({ en: { title: "Beta poll" } }),
    });
    await loadPanelPlugins(h.deps);
    const [alpha, beta] = h.registry.entriesFor("room.header.actions").map((e) => e.ctx);
    assert.ok(alpha && beta);
    assert.equal(alpha.t("title"), "Alpha poll");
    assert.equal(beta.t("title"), "Beta poll");
    assert.equal(alpha.locale.value, "en");

    h.setLocale("tr");
    assert.equal(alpha.locale.value, "tr");
    assert.equal(alpha.t("title"), "Alfa anket");
    assert.equal(beta.t("title"), "Beta poll");
  });

  it("gives each plugin a realtime bound to its own id", async () => {
    const subscribed: string[] = [];
    const hub = createPluginRealtimeHub({
      subscribe: async (input) => {
        subscribed.push(input.pluginId);
        return { ok: true };
      },
      unsubscribe: () => undefined,
      log: () => undefined,
    });
    const seen: string[] = [];
    const listen = {
      default: {
        setup: (ctx: { slots: { register(s: string, c: unknown): void } }) =>
          ctx.slots.register("room.header.actions", {}),
      },
    };
    const h = harness(
      [entry("alpha"), entry("beta")],
      { "/s/alpha.js": listen, "/s/beta.js": listen },
      { createRealtime: hub.createRealtime },
    );
    await loadPanelPlugins(h.deps);
    for (const { pluginId, ctx } of h.registry.entriesFor("room.header.actions")) {
      ctx.realtime.channel("cards", { roomId: "r5" }).on("card.moved", () => seen.push(pluginId));
    }

    hub.dispatch({
      type: "plugin.channel.event",
      pluginId: "beta",
      channel: "cards",
      roomId: "r5",
      key: null,
      event: "card.moved",
      data: {},
    });

    assert.deepEqual(subscribed.sort(), ["alpha", "beta"]);
    assert.deepEqual(seen, ["beta"]);
  });

  const slotOnly = {
    default: {
      setup: (ctx: { slots: { register(s: string, c: unknown): void } }) =>
        ctx.slots.register("room.header.actions", {}),
    },
  };

  it("reads the current user from the source on every call, reactively", async () => {
    const user = shallowRef<PanelUser | null>(panelUser("ada"));
    const h = harness(
      [entry("alpha"), entry("beta")],
      { "/s/alpha.js": slotOnly, "/s/beta.js": slotOnly },
      { currentUser: () => user.value },
    );
    await loadPanelPlugins(h.deps);
    const contexts = h.registry.entriesFor("room.header.actions").map((e) => e.ctx);
    const seen = contexts.map((ctx) => computed(() => ctx.me()?.id ?? null));
    const read = () => seen.map((id) => id.value);

    assert.deepEqual(read(), ["ada", "ada"]);
    user.value = panelUser("grace");
    assert.deepEqual(read(), ["grace", "grace"]);
    user.value = null;
    assert.deepEqual(read(), [null, null]);
  });

  it("builds avatar URLs with the injected builder", async () => {
    const h = harness(
      [entry("alpha")],
      { "/s/alpha.js": slotOnly },
      { avatarUrl: (user, size) => `/avatar/${user.id}/${size}` },
    );
    await loadPanelPlugins(h.deps);
    const ctx = h.registry.entriesFor("room.header.actions")[0]?.ctx;
    assert.ok(ctx);
    assert.equal(ctx.avatarUrl(panelUser("ada"), "sm"), "/avatar/ada/sm");
  });

  it("does not warn about supported functions", async (t) => {
    const warn = t.mock.method(console, "warn", () => undefined);
    const h = harness([entry("alpha")], { "/s/alpha.js": slotOnly });
    await loadPanelPlugins(h.deps);
    const ctx = h.registry.entriesFor("room.header.actions")[0]?.ctx;
    assert.ok(ctx);
    ctx.me();
    ctx.avatarUrl(panelUser("ada"), "sm");
    ctx.t("title");
    ctx.navigation.openRoom("r5");
    assert.equal(warn.mock.callCount(), 0);
  });

  it("opens rooms through the injected function", async () => {
    const opened: string[] = [];
    const listen = {
      default: {
        setup: (ctx: { slots: { register(s: string, c: unknown): void } }) =>
          ctx.slots.register("room.header.actions", {}),
      },
    };
    const h = harness(
      [entry("alpha"), entry("beta")],
      { "/s/alpha.js": listen, "/s/beta.js": listen },
      { openRoom: (roomId) => opened.push(roomId) },
    );
    await loadPanelPlugins(h.deps);
    for (const { pluginId, ctx } of h.registry.entriesFor("room.header.actions")) {
      ctx.navigation.openRoom(pluginId);
    }
    assert.deepEqual(opened, ["alpha", "beta"]);
  });

  it("falls back to en, then to the key, and interpolates values", async () => {
    const h = harness([entry("alpha")], {
      "/s/alpha.js": withCatalog({ en: { votes: "{count} votes" } }),
    });
    await loadPanelPlugins(h.deps);
    const ctx = h.registry.entriesFor("room.header.actions")[0]?.ctx;
    assert.ok(ctx);
    h.setLocale("tr");
    assert.equal(ctx.t("votes", { count: 3 }), "3 votes");
    assert.equal(ctx.t("missing.key"), "missing.key");
  });
});
