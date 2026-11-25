import { type Directory } from "@abinest/contracts";

interface MuteRoom {
  id: string;
  mutedAt: string | null;
  unreadCount: number;
}

function patchMuted<T extends { id: string; mutedAt: string | null }>(
  room: T,
  roomId: string,
  mutedAt: string | null,
): T {
  if (room.id !== roomId) {
    return room;
  }
  return { ...room, mutedAt };
}

/** Apply a personal mute cursor to every directory list that can show the room. */
export function applyRoomMute(
  directory: Directory,
  roomId: string,
  mutedAt: string | null,
): Directory {
  return {
    ...directory,
    projects: directory.projects.map((project) => ({
      ...project,
      workspaces: project.workspaces.map((workspace) => ({
        ...workspace,
        rooms: workspace.rooms.map((room) => patchMuted(room, roomId, mutedAt)),
      })),
    })),
    privateRooms: directory.privateRooms.map((room) => patchMuted(room, roomId, mutedAt)),
    groupRooms: directory.groupRooms.map((room) => patchMuted(room, roomId, mutedAt)),
  };
}

export function findDirectoryRoom(directory: Directory, roomId: string): MuteRoom | null {
  const lists: MuteRoom[][] = [
    directory.projects.flatMap((project) =>
      project.workspaces.flatMap((workspace) => workspace.rooms),
    ),
    directory.privateRooms,
    directory.groupRooms,
  ];
  for (const list of lists) {
    const found = list.find((room) => room.id === roomId);
    if (found) {
      return found;
    }
  }
  return null;
}
