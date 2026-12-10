import { assertRoomQuery } from "./room-query.ts";

import type { PanelPluginNavigation, PanelRoomQuery } from "@abinest/plugin-sdk-panel";

export interface PluginRoomLocation {
  name: "rooms";
  params: { roomId: string };
  query: PanelRoomQuery;
}

export function createPluginNavigation(
  navigate: (location: PluginRoomLocation, replace: boolean) => void,
): PanelPluginNavigation {
  return {
    openRoom(roomId, { query = {}, replace = false } = {}) {
      if (typeof roomId !== "string" || roomId === "") {
        throw new Error("openRoom needs a room id");
      }
      assertRoomQuery(query);
      navigate({ name: "rooms", params: { roomId }, query: { ...query } }, replace);
    },
  };
}
