import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { definePlugin } from "../src/define-plugin.js";
import {
  type PluginAppCtx,
  type PluginChannelDefinition,
  type PluginRoomTypeDefinition,
} from "../src/types.js";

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

  it("registers a channel and sees a host rejection on publish", async () => {
    const registered: PluginChannelDefinition[] = [];
    const published: unknown[] = [];
    const app = {
      realtime: {
        registerChannel: (channel: PluginChannelDefinition) => {
          registered.push(channel);
        },
        publish: (input: unknown) => {
          published.push(input);
          return Promise.reject(new Error("unknown channel"));
        },
      },
    } as unknown as PluginAppCtx;
    const input = { channel: "cards", roomId: "r5", event: "card.moved", data: { cardId: "c1" } };
    const plugin = definePlugin({
      start: (ctx) => {
        ctx.realtime.registerChannel({ name: "cards", scope: "room", roomKinds: ["CHAT"] });
        return ctx.realtime.publish(input);
      },
    });

    await assert.rejects(() => Promise.resolve(plugin.start(app)), /unknown channel/);
    assert.deepEqual(registered, [{ name: "cards", scope: "room", roomKinds: ["CHAT"] }]);
    assert.deepEqual(published, [input]);
  });

  it("types the channel calls", () => {
    const publish: PluginAppCtx["realtime"]["publish"] = () => Promise.resolve();
    const kick: PluginAppCtx["realtime"]["kick"] = () => Promise.resolve();

    void publish({ channel: "session", key: "s1", event: "vote.cast", data: {} });
    // @ts-expect-error channel is required
    void publish({ key: "s1", event: "vote.cast", data: {} });
    // @ts-expect-error data must be an object
    void publish({ channel: "session", key: "s1", event: "vote.cast", data: "text" });
    // @ts-expect-error event is required
    void publish({ channel: "session", key: "s1", data: {} });
    // @ts-expect-error userId is required
    void kick({ channel: "session", key: "s1" });
  });
});
