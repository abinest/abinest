import type {
  PanelEmbedRendererProps,
  PanelPluginChannel,
  PanelPluginChannelStatus,
  PanelPluginCtx,
  PanelPluginRuntimeCtx,
} from "../src/types.js";

declare const ctx: PanelPluginRuntimeCtx;
declare const setupCtx: PanelPluginCtx;
declare const embedProps: PanelEmbedRendererProps;

const channel: PanelPluginChannel = ctx.realtime.channel("session", { roomId: "r5", key: "s1" });
ctx.realtime.channel("cards", { roomId: "r5" });
ctx.realtime.channel("lobby", {});

// @ts-expect-error the target is required
ctx.realtime.channel("cards");
// @ts-expect-error a handle addresses only the calling plugin's channels
ctx.realtime.channel("cards", { pluginId: "other-plugin" });

const status: PanelPluginChannelStatus = channel.status.value;
// @ts-expect-error the status is read-only
channel.status.value = "joined";

const stopOn: () => void = channel.on("vote.cast", (data) => {
  const _optionId: unknown = data.optionId;
});
channel.on("vote.cast", async () => undefined);
channel.on("vote.cast", (data) => {
  // @ts-expect-error event data is read-only
  data.optionId = 1;
});
// @ts-expect-error the handler is required
channel.on("vote.cast");

const stopReconnect: () => void = channel.onReconnect(async () => undefined);
// @ts-expect-error the reconnect handler receives no arguments
channel.onReconnect((_roomId: string) => undefined);
channel.release();

// @ts-expect-error handles belong to mounted components, not to setup
void setupCtx.realtime;
// @ts-expect-error cards receive live data through a channel
void embedProps.data;

void [status, stopOn, stopReconnect];
