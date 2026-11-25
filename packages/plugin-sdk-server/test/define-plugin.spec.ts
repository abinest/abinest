import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { definePlugin } from "../src/define-plugin.js";
import { type PluginAppCtx } from "../src/types.js";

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
});
