import {
  type CallUpdatedEvent,
  type CallView,
  type DirectoryChangedEvent,
  type MessageCreatedEvent,
  type MessageUpdatedEvent,
  type NotificationEvent,
  type PluginChannelEndedEvent,
  type PluginChannelEndedReason,
  type PluginChannelEvent,
  type PresenceSelfUpdatedEvent,
  type PresenceUpdatedEvent,
  type RoomMuteUpdatedEvent,
  type RoomReadUpdatedEvent,
  type RoomUnreadUpdatedEvent,
} from "@abinest/contracts";
import { Injectable, Logger } from "@nestjs/common";
import { type Server } from "socket.io";

import {
  parsePluginChannelName,
  pluginChannelName,
  pluginIndexName,
  type PluginChannelAddress,
} from "./plugin-channel-names";

export type PersonalRealtimeEvent =
  | RoomUnreadUpdatedEvent
  | RoomReadUpdatedEvent
  | RoomMuteUpdatedEvent
  | DirectoryChangedEvent
  | PresenceSelfUpdatedEvent
  | CallUpdatedEvent
  | NotificationEvent;

type FetchedSocket = Awaited<ReturnType<Server["fetchSockets"]>>[number];

/** Fan-out helper used after successful HTTP commits. No-ops until the gateway binds a server. */
@Injectable()
export class RealtimePublisher {
  private readonly logger = new Logger(RealtimePublisher.name);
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

  emitPluginChannelEvent(event: PluginChannelEvent): void {
    this.server?.to(pluginChannelName(event)).emit("event", event);
  }

  async kickFromPluginChannel(address: PluginChannelAddress, userId: string): Promise<void> {
    const name = pluginChannelName(address);
    for (const socket of await this.userSockets(userId)) {
      this.endPluginChannels(socket, "kicked", (joined) => pluginChannelName(joined) === name);
    }
  }

  closePluginChannel(address: PluginChannelAddress): void {
    const name = pluginChannelName(address);
    const event: PluginChannelEndedEvent = {
      type: "plugin.channel.ended",
      ...address,
      reason: "closed",
    };
    this.server?.to(name).emit("event", event);
    this.server?.in(name).socketsLeave(name);
  }

  /** Local only: every API process runs its own plugin workers. */
  async evictPluginChannels(pluginId: string): Promise<void> {
    const index = pluginIndexName(pluginId);
    const sockets = (await this.server?.local.in(index).fetchSockets()) ?? [];
    for (const socket of sockets) {
      this.endPluginChannels(socket, "unavailable", (joined) => joined.pluginId === pluginId);
      socket.leave(index);
    }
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
    void this.revokePluginChannels(userId, roomId).catch((error: unknown) => {
      this.logger.warn(
        `Failed to revoke plugin channels of ${userId} in room ${roomId}: ${String(error)}`,
      );
    });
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

  private async revokePluginChannels(userId: string, roomId: string): Promise<void> {
    for (const socket of await this.userSockets(userId)) {
      this.endPluginChannels(socket, "revoked", (joined) => joined.roomId === roomId);
    }
  }

  private async userSockets(userId: string): Promise<FetchedSocket[]> {
    return (await this.server?.in(this.userChannel(userId)).fetchSockets()) ?? [];
  }

  private endPluginChannels(
    socket: FetchedSocket,
    reason: PluginChannelEndedReason,
    matches: (joined: PluginChannelAddress) => boolean,
  ): void {
    for (const name of socket.rooms) {
      const address = parsePluginChannelName(name);
      if (address && matches(address)) {
        const event: PluginChannelEndedEvent = { type: "plugin.channel.ended", ...address, reason };
        socket.emit("event", event);
        socket.leave(name);
      }
    }
  }
}
