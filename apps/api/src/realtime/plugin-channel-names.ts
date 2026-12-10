import { type PluginChannelEvent } from "@abinest/contracts";

export type PluginChannelAddress = Pick<
  PluginChannelEvent,
  "pluginId" | "channel" | "roomId" | "key"
>;

// No part may contain ":", and `roomId` and `key` are never empty, so a name splits back into them.
export function pluginChannelName({
  pluginId,
  channel,
  roomId,
  key,
}: PluginChannelAddress): string {
  return `plugin:${pluginId}:${channel}:${roomId ?? ""}:${key ?? ""}`;
}

/** Joined by every subscriber of a plugin, so the host can find them without knowing the keys. */
export function pluginIndexName(pluginId: string): string {
  return `plugin-index:${pluginId}`;
}

export function parsePluginChannelName(name: string): PluginChannelAddress | null {
  const parts = name.split(":");
  const [prefix, pluginId, channel, roomId, key] = parts;
  if (parts.length !== 5 || prefix !== "plugin" || !pluginId || !channel) {
    return null;
  }
  return { pluginId, channel, roomId: roomId || null, key: key || null };
}
