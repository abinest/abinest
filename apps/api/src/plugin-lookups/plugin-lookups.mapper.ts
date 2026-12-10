import { type PluginMember, type PluginRoom, type PluginUser } from "@abinest/contracts";

import { type MembershipRole, type RoomKind, type UserRole } from "../generated/prisma/enums";
import { toRoomPlugin } from "../rooms/rooms.mapper";

export const pluginUserSelect = {
  id: true,
  email: true,
  name: true,
  avatarUpdatedAt: true,
  role: true,
} as const;

interface UserRow {
  id: string;
  email: string;
  name: string | null;
  avatarUpdatedAt: Date | null;
  role: UserRole;
}

export function toPluginUser(user: UserRow): PluginUser {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    avatarUpdatedAt: user.avatarUpdatedAt?.toISOString() ?? null,
    bot: user.role === "BOT",
  };
}

export function toPluginMember(membership: { role: MembershipRole; user: UserRow }): PluginMember {
  return { ...toPluginUser(membership.user), role: membership.role };
}

export function toPluginRoom(room: {
  id: string;
  kind: RoomKind;
  name: string | null;
  archivedAt: Date | null;
  pluginId: string | null;
  pluginRoomType: string | null;
  workspace: { projectId: string } | null;
}): PluginRoom {
  return {
    id: room.id,
    kind: room.kind,
    name: room.name,
    archived: room.archivedAt !== null,
    projectId: room.workspace?.projectId ?? null,
    plugin: toRoomPlugin(room),
  };
}
