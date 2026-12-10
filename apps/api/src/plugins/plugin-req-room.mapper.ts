import { type PluginReqRoom } from "@abinest/plugin-sdk-server";

import { type VisibleRoom } from "../rooms/room-access";
import { toRoomPlugin } from "../rooms/rooms.mapper";

export function toPluginReqRoom(room: VisibleRoom): PluginReqRoom {
  return {
    id: room.id,
    kind: room.kind,
    archived: room.archivedAt !== null,
    projectId: room.workspace?.projectId ?? null,
    plugin: toRoomPlugin(room),
  };
}
