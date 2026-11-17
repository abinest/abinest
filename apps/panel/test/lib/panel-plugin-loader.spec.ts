import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { loadPanelPlugins, type PanelPluginLoaderDeps } from "../../src/lib/panel-plugin-loader.ts";
import {
  createSetupRegistrations,
  createSlotRegistry,
} from "../../src/lib/panel-plugin-registry.ts";

import type { PluginUiEntry } from "@abinest/contracts";

const entry = (pluginId: string): PluginUiEntry => ({
  pluginId,
  version: "1.0.0",
  script: `/s/${pluginId}.js`,
  style: null,
});

function harness(
  entries: PluginUiEntry[],
  modules: Record<string, unknown>,
  overrides: Partial<PanelPluginLoaderDeps> = {},
) {
  const registry = createSlotRegistry();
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
    createRegistrations: createSetupRegistrations,
    registry,
    log: (message) => logs.push(message),
    ...overrides,
  };
  return { deps, registry, logs, styles };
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
