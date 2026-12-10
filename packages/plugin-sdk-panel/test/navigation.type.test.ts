import { defineComponent, type PropType } from "vue";

import type {
  PanelComposerActivation,
  PanelPluginCtx,
  PanelPluginNavigation,
  PanelPluginRuntimeCtx,
  PanelRoomOpenOptions,
  PanelRoomQuery,
} from "../src/index.js";

declare const ctx: PanelPluginRuntimeCtx;
declare const setupCtx: PanelPluginCtx;
declare const activation: PanelComposerActivation;

const icon = defineComponent({ setup: () => () => null });

const withQuery = defineComponent({
  props: {
    roomId: { type: String, required: true },
    query: { type: Object as PropType<PanelRoomQuery>, required: true },
  },
  setup: () => () => null,
});
setupCtx.rooms.registerRenderer({
  type: "board",
  label: "room.board",
  icon,
  component: withQuery,
});

const withoutQuery = defineComponent({
  props: { roomId: { type: String, required: true } },
  setup: () => () => null,
});
setupCtx.rooms.registerRenderer({
  type: "board",
  label: "room.board",
  icon,
  component: withoutQuery,
});

const navigation: PanelPluginNavigation = ctx.navigation;
const options: PanelRoomOpenOptions = { query: { issue: "42" }, replace: true };
navigation.openRoom("room-1", options);
activation.navigation.openRoom("room-1");

// @ts-expect-error query values are strings
ctx.navigation.openRoom("room-1", { query: { issue: 42 } });

declare const query: PanelRoomQuery;
// @ts-expect-error the query is read-only
query.issue = "43";

// @ts-expect-error there is no navigation during setup
void setupCtx.navigation;
