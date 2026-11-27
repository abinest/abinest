import { type MessageCreatedEvent } from "@abinest/contracts";

function sameFileIds(left: readonly string[], right: readonly string[]): boolean {
  return left.length === right.length && left.every((id, index) => id === right[index]);
}

interface InFlightCandidate {
  status: "queued" | "sending" | "failed";
  roomId: string;
  kind: "chat" | "thread" | "reply";
  threadId: string | null;
  parentId: string | null;
  title: string | null;
  body: string;
  fileIds: readonly string[];
}

/** True when a live event is the caller's single in-flight send for that room. */
export function matchesInFlight(
  item: InFlightCandidate,
  event: MessageCreatedEvent,
  callerId: string,
): boolean {
  if (item.status !== "sending") {
    return false;
  }
  if (
    item.roomId !== event.roomId ||
    event.message.author.id !== callerId ||
    event.message.kind !== "USER"
  ) {
    return false;
  }
  if (event.message.body !== item.body) {
    return false;
  }

  const attachmentIds = event.message.attachments.map((file) => file.id);
  if (!sameFileIds(item.fileIds, attachmentIds)) {
    return false;
  }

  if (item.kind === "reply") {
    return event.threadId === item.threadId && event.message.parentId === item.threadId;
  }

  if (item.kind === "thread") {
    return (
      event.threadId === null &&
      event.message.parentId === null &&
      event.message.title === item.title
    );
  }

  return (
    event.threadId === null &&
    event.message.title === "" &&
    (event.message.parentId ?? null) === (item.parentId ?? null)
  );
}
