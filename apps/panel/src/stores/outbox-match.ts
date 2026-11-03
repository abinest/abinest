import { type MessageCreatedEvent } from "@app/contracts";

interface InFlightCandidate {
  status: "queued" | "sending" | "failed";
  roomId: string;
  kind: "chat" | "thread" | "reply";
  threadId: string | null;
  parentId: string | null;
  title: string | null;
  body: string;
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
  if (item.roomId !== event.roomId || event.message.author.id !== callerId) {
    return false;
  }
  if (event.message.body !== item.body) {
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
