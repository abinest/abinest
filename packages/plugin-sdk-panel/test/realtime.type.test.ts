import type { PanelPluginCtx, PanelPluginRuntimeCtx } from "../src/types.js";

declare const ctx: PanelPluginRuntimeCtx;
declare const setupCtx: PanelPluginCtx;

const stopOn: () => void = ctx.realtime.on("r5", "card.moved", (data) => {
  const _cardId: unknown = data.cardId;
});
ctx.realtime.on("r5", "card.moved", async () => undefined);

// @ts-expect-error the handler is required
ctx.realtime.on("r5", "card.moved");
// @ts-expect-error the event name is required
ctx.realtime.on("r5", (_data: Readonly<Record<string, unknown>>) => undefined);
ctx.realtime.on("r5", "card.moved", (data) => {
  // @ts-expect-error event data is read-only
  data.cardId = 1;
});

const stopReconnect: () => void = ctx.realtime.onReconnect("r5", () => undefined);
ctx.realtime.onReconnect("r5", async () => undefined);
// @ts-expect-error the reconnect handler receives no arguments
ctx.realtime.onReconnect("r5", (_roomId: string) => undefined);

// @ts-expect-error listeners belong to mounted components, not to setup
void setupCtx.realtime;

void [stopOn, stopReconnect];

const received: unknown[] = [];
ctx.realtime.on("r5", "card.moved", (data) => received.push(data));
ctx.realtime.onReconnect("r5", () => received.push("reconnected"));
