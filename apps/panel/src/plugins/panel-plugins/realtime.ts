import { subscribePluginChannel, unsubscribePluginChannel } from "@/composables/useRealtimeSocket";
import { createPluginRealtimeHub } from "@/lib/plugin-realtime";

export const pluginRealtime = createPluginRealtimeHub({
  subscribe: subscribePluginChannel,
  unsubscribe: unsubscribePluginChannel,
  log: (message, error) => console.error(message, error),
});
