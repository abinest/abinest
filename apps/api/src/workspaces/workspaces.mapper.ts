import { type Workspace, type WorkspaceRoom, type WorkspaceRoomKind } from "@abinest/contracts";

import { storedRoomName, toRoomPlugin } from "../rooms/rooms.mapper";

export function toWorkspace(row: {
  id: string;
  name: string;
  slug: string;
  position: number;
  createdAt: Date;
  updatedAt: Date;
  project: { slug: string };
}): Workspace {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    projectSlug: row.project.slug,
    position: row.position,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function toWorkspaceRoom(
  row: {
    id: string;
    name: string | null;
    slug: string;
    kind: WorkspaceRoomKind;
    pluginId: string | null;
    pluginRoomType: string | null;
    position: number | null;
    archivedAt: Date | null;
    createdAt: Date;
    updatedAt: Date;
  },
  cursor: { unreadCount: number; lastReadSequence: number; mutedAt?: Date | null } = {
    unreadCount: 0,
    lastReadSequence: 0,
    mutedAt: null,
  },
): WorkspaceRoom {
  return {
    id: row.id,
    name: storedRoomName(row),
    slug: row.slug,
    kind: row.kind,
    plugin: toRoomPlugin(row),
    position: row.position,
    archivedAt: row.archivedAt?.toISOString() ?? null,
    unreadCount: cursor.unreadCount,
    lastReadSequence: cursor.lastReadSequence,
    mutedAt: cursor.mutedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}
