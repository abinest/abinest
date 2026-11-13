import {
  type SearchFileItem,
  type SearchMessageItem,
  type SearchPersonItem,
  type SearchRoomItem,
} from "@abinest/contracts";

export type SpotlightRow =
  | { kind: "person"; item: SearchPersonItem }
  | { kind: "room"; item: SearchRoomItem }
  | { kind: "message"; item: SearchMessageItem }
  | { kind: "file"; item: SearchFileItem };

export function spotlightKeyboardRows(groups: {
  people: SearchPersonItem[];
  rooms: SearchRoomItem[];
  messages: SearchMessageItem[];
  files: SearchFileItem[];
}): SpotlightRow[] {
  return [
    ...groups.people.map((item) => ({ kind: "person" as const, item })),
    ...groups.rooms.map((item) => ({ kind: "room" as const, item })),
    ...groups.messages.map((item) => ({ kind: "message" as const, item })),
    ...groups.files.map((item) => ({ kind: "file" as const, item })),
  ];
}

export function fileSecondLine(item: SearchFileItem): string {
  if (item.preview.length > 0) {
    return `${item.room.name} · ${item.preview}`;
  }
  return item.room.name;
}

/** A reply attachment opens that reply, using the hit's message id. */
export function filePermalink(item: SearchFileItem): {
  name: "room-message";
  params: { roomId: string; messageId: string };
} {
  return {
    name: "room-message",
    params: {
      roomId: item.room.id,
      messageId: item.messageId,
    },
  };
}
