import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { definePlugin } from "../src/define-plugin.js";
import { type PluginAppCtx, type PluginRoomTypeDefinition } from "../src/types.js";

async function start(_app: PluginAppCtx): Promise<void> {
  return undefined;
}

describe("definePlugin", () => {
  it("accepts start only", () => {
    const plugin = definePlugin({ start });
    assert.equal(typeof plugin.start, "function");
    assert.equal(plugin.stop, undefined);
  });

  it("accepts optional stop", () => {
    const plugin = definePlugin({ start, stop: () => undefined });
    assert.equal(typeof plugin.stop, "function");
  });

  it("rejects extra keys", () => {
    assert.throws(() => definePlugin({ start, extra: true } as never));
  });

  it("registers a room type during start and sees the host reject a late call", async () => {
    const registered: PluginRoomTypeDefinition[] = [];
    let starting = true;
    const app = {
      rooms: {
        registerType: (roomType: PluginRoomTypeDefinition) => {
          if (!starting) {
            throw new Error("plugin is stopped");
          }
          registered.push(roomType);
        },
      },
    } as unknown as PluginAppCtx;
    let late: (() => void) | undefined;
    const plugin = definePlugin({
      start: (ctx) => {
        ctx.rooms.registerType({ type: "board" });
        late = () => {
          ctx.rooms.registerType({ type: "wiki" });
        };
      },
    });

    await plugin.start(app);
    starting = false;

    assert.throws(() => late?.(), /plugin is stopped/);
    assert.deepEqual(registered, [{ type: "board" }]);
  });

  it("publishes a room event during start and sees a host rejection", async () => {
    const published: unknown[] = [];
    const app = {
      realtime: {
        publish: (input: unknown) => {
          published.push(input);
          return Promise.reject(new Error("room not found"));
        },
      },
    } as unknown as PluginAppCtx;
    const plugin = definePlugin({
      start: (ctx) =>
        ctx.realtime.publish({ roomId: "r5", event: "card.moved", data: { cardId: "c1" } }),
    });

    await assert.rejects(() => Promise.resolve(plugin.start(app)), /room not found/);
    assert.deepEqual(published, [{ roomId: "r5", event: "card.moved", data: { cardId: "c1" } }]);
  });

  it("types realtime.publish input", () => {
    const publish: PluginAppCtx["realtime"]["publish"] = () => Promise.resolve();

    // @ts-expect-error roomId is required
    void publish({ event: "card.moved", data: {} });
    // @ts-expect-error data must be an object
    void publish({ roomId: "r5", event: "card.moved", data: "text" });
    // @ts-expect-error event is required
    void publish({ roomId: "r5", data: {} });
  });
});
