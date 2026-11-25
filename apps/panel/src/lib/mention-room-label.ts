import { type Directory } from "@abinest/contracts";

function personLabel(name: string | null, email: string): string {
  const trimmed = name?.trim() ?? "";
  if (trimmed.length > 0) {
    return trimmed;
  }
  return email;
}

/** Directory label for a mention row. Null when that room is not in the payload. */
export function mentionRoomLabel(directory: Directory, roomId: string): string | null {
  for (const project of directory.projects) {
    for (const workspace of project.workspaces) {
      const room = workspace.rooms.find((item) => item.id === roomId);
      if (room) {
        return room.name;
      }
    }
  }

  const direct = directory.privateRooms.find((room) => room.id === roomId);
  if (direct) {
    return personLabel(direct.otherUser.name, direct.otherUser.email);
  }

  const group = directory.groupRooms.find((room) => room.id === roomId);
  if (group) {
    return group.name;
  }

  return null;
}
