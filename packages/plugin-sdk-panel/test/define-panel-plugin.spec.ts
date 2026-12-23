import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { definePanelPlugin } from "../src/define-panel-plugin.js";
import { PANEL_SLOT_IDS, type PanelSlotId } from "../src/types.js";

describe("definePanelPlugin", () => {
  it("accepts setup only", () => {
    const plugin = definePanelPlugin({ setup: () => undefined });
    assert.equal(typeof plugin.setup, "function");
  });

  it("accepts async setup", () => {
    const plugin = definePanelPlugin({ setup: async () => undefined });
    assert.equal(typeof plugin.setup, "function");
  });

  it("rejects missing or non-function setup", () => {
    assert.throws(() => definePanelPlugin({} as never));
    assert.throws(() => definePanelPlugin({ setup: true } as never));
  });

  it("rejects extra keys", () => {
    assert.throws(() => definePanelPlugin({ setup: () => undefined, extra: true } as never));
  });
});

describe("PANEL_SLOT_IDS", () => {
  it("lists every slot of PanelSlotProps", () => {
    const slots: Record<PanelSlotId, true> = { "room.header.actions": true };
    assert.deepEqual([...PANEL_SLOT_IDS].sort(), Object.keys(slots).sort());
  });
});
