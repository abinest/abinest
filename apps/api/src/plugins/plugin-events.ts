import { type Message } from "@abinest/contracts";

/** In-process plugin bus event for a persisted room message that may be a slash command. */
export const MESSAGE_COMMAND_EVENT = "message.command";

export interface MessageCommandEvent {
  room: { id: string; kind: string };
  message: Message;
}
