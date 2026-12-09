import {
  type CallUpdatedEvent,
  type CallView,
  type DirectoryChangedEvent,
  type MessageCreatedEvent,
  type MessageUpdatedEvent,
  type NotificationEvent,
  type PluginEmbedUpdatedEvent,
  type PluginEvent,
  type PresenceSelfUpdatedEvent,
  type PresenceUpdatedEvent,
  type RoomMuteUpdatedEvent,
  type RoomReadUpdatedEvent,
  type RoomUnreadUpdatedEvent,
} from "@abinest/contracts";
import { Injectable } from "@nestjs/common";
import { type Server } from "socket.io";

export type PersonalRealtimeEvent =
  | RoomUnreadUpdatedEvent
  | RoomReadUpdatedEvent
  | RoomMuteUpdatedEvent
  | DirectoryChangedEvent
  | PresenceSelfUpdatedEvent
  | CallUpdatedEvent
  | NotificationEvent;

/** Fan-out helper used after successful HTTP commits. No-ops until the gateway binds a server. */
@Injectable()
export class RealtimePublisher {
  private server: Server | null = null;

  bind(server: Server): void {
    this.server = server;
  }

  emitMessageCreated(event: MessageCreatedEvent): void {
    this.server?.to(this.roomChannel(event.roomId)).emit("event", event);
  }

  emitMessageUpdated(event: MessageUpdatedEvent): void {
    this.server?.to(this.roomChannel(event.roomId)).emit("event", event);
  }

  emitPluginEmbedUpdated(event: PluginEmbedUpdatedEvent): void {
    this.server?.to(this.roomChannel(event.roomId)).emit("event", event);
  }

  emitPluginEvent(event: PluginEvent): void {
    this.server?.to(this.roomChannel(event.roomId)).emit("event", event);
  }

  emitToUser(userId: string, event: PersonalRealtimeEvent): void {
    this.server?.to(this.userChannel(userId)).emit("event", event);
  }

  emitDirectoryChanged(userIds: string[], roomId?: string): void {
    const unique = [...new Set(userIds)];
    const event: DirectoryChangedEvent = {
      type: "directory.changed",
      ...(roomId ? { roomId } : {}),
    };
    for (const userId of unique) {
      this.emitToUser(userId, event);
    }
  }

  emitCallUpdated(call: CallView, userIds: string[]): void {
    const event: CallUpdatedEvent = { type: "call.updated", call };
    for (const userId of userIds) {
      this.emitToUser(userId, event);
    }
  }

  /** Room fan-out does not re-check access, so a lost participant must be removed server-side. */
  removeUserFromRoom(userId: string, roomId: string): void {
    this.server?.in(this.userChannel(userId)).socketsLeave(this.roomChannel(roomId));
  }

  emitPresenceUpdated(event: PresenceUpdatedEvent): void {
    this.server?.to(this.presenceChannel(event.userId)).emit("event", event);
  }

  emitPresenceSelfUpdated(userId: string, event: PresenceSelfUpdatedEvent): void {
    this.emitToUser(userId, event);
  }

  userChannel(userId: string): string {
    return `user:${userId}`;
  }

  roomChannel(roomId: string): string {
    return `room:${roomId}`;
  }

  presenceChannel(userId: string): string {
    return `presence:${userId}`;
  }
}
