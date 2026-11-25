import { defineComponent } from "vue";

import type { PanelPluginCtx } from "../src/types.js";

declare const ctx: PanelPluginCtx;

const ok = defineComponent({
  props: { roomId: { type: String, required: true }, archived: Boolean },
  setup: () => () => null,
});
ctx.slots.register("room.header.actions", ok);

const wrong = defineComponent({
  props: { roomId: { type: Number, required: true } },
  setup: () => () => null,
});
// @ts-expect-error roomId must accept a string
ctx.slots.register("room.header.actions", wrong);

// @ts-expect-error unknown slot id
ctx.slots.register("nope", ok);
