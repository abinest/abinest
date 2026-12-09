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
});
