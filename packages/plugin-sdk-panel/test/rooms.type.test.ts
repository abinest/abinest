import { defineComponent } from "vue";

import type { PanelPluginCtx, PanelSlotProps } from "../src/types.js";

declare const ctx: PanelPluginCtx;

const icon = defineComponent({ setup: () => () => null });

const board = defineComponent({
  props: {
    roomId: { type: String, required: true },
    roomType: String,
    archived: Boolean,
  },
  setup: () => () => null,
});
ctx.rooms.registerRenderer({ type: "board", label: "room.board", icon, component: board });

const wrongRoomId = defineComponent({
  props: { roomId: { type: Number, required: true } },
  setup: () => () => null,
});
// @ts-expect-error roomId must accept a string
ctx.rooms.registerRenderer({ type: "board", label: "room.board", icon, component: wrongRoomId });

const needsUnknownProp = defineComponent({
  props: { roomId: { type: String, required: true }, extra: { type: String, required: true } },
  setup: () => () => null,
});
ctx.rooms.registerRenderer({
  type: "board",
  label: "room.board",
  icon,
  // @ts-expect-error the host does not pass `extra`
  component: needsUnknownProp,
});

const _kind: PanelSlotProps["room.header.actions"]["roomKind"] = "PLUGIN";
