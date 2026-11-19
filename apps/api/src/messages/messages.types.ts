import { type Message } from "@abinest/contracts";

import { type UserRole } from "../generated/prisma/client";
import { type VisibleRoom } from "../rooms/room-access";

/**
 * Who is creating a message. Built once from the session (or the plugin persona) so guards and
 * after-commit listeners get the role without querying for it.
 * Not the same as the contracts `MessageAuthor`, which is the public profile shown on a message.
 */
export interface MessageCreateAuthor {
  userId: string;
  role: UserRole;
}

export interface MessageCreateGuardInput {
  author: MessageCreateAuthor;
  room: Pick<VisibleRoom, "id" | "kind">;
  body: string;
}

export interface MessageCreateGuard {
  /** Throws to reject a create before anything is persisted. */
  assertCanCreate(input: MessageCreateGuardInput): Promise<void> | void;
}

export interface MessageCreatedEvent {
  room: { id: string; kind: string };
  message: Message;
  author: MessageCreateAuthor;
}
