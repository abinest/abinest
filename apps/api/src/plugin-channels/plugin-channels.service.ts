import {
  ErrorCode,
  pluginChannelEventSchema,
  pluginChannelSubscribeSchema,
  type AuthUser,
  type PluginChannelAck,
  type PluginChannelSubscribeInput,
} from "@abinest/contracts";
import {
  type PluginChannelAuthorizeCtx,
  type PluginChannelDefinition,
  type PluginChannelTarget,
} from "@abinest/plugin-sdk-server";
import { Injectable, Logger, type OnModuleInit } from "@nestjs/common";

import { SessionService } from "../auth/session.service";
import { AppException } from "../common/errors/app.exception";
import {
  type PluginChannelCloseInput,
  type PluginChannelKickInput,
  type PluginChannelPublishInput,
} from "../plugins/plugin-channel-gateway";
import { PluginChannelRegistry } from "../plugins/plugin-channel-registry";
import { toPluginReqRoom } from "../plugins/plugin-req-room.mapper";
import { PrismaService } from "../prisma/prisma.service";
import { PluginChannelAccess } from "../realtime/plugin-channel-access";
import { type PluginChannelAddress } from "../realtime/plugin-channel-names";
import { RealtimePublisher } from "../realtime/realtime.publisher";
import { loadVisibleRoom, type VisibleRoom } from "../rooms/room-access";

const DENIED = { ok: false, reason: "denied" } as const;
const UNAVAILABLE = { ok: false, reason: "unavailable" } as const;

/**
 * Who may subscribe to a plugin channel, and what a plugin may send to one. The host's checks run
 * first; the plugin's `authorize` can only narrow them.
 */
@Injectable()
export class PluginChannelsService implements OnModuleInit {
  private readonly logger = new Logger(PluginChannelsService.name);

  constructor(
    private readonly sessions: SessionService,
    private readonly prisma: PrismaService,
    private readonly registry: PluginChannelRegistry,
    private readonly realtime: RealtimePublisher,
    private readonly access: PluginChannelAccess,
  ) {}

  onModuleInit(): void {
    this.access.configure((rawToken, input) => this.decide(rawToken, input));
  }

  async decide(rawToken: string, input: PluginChannelSubscribeInput): Promise<PluginChannelAck> {
    const user = await this.signedInUser(rawToken);
    if (!user) {
      return DENIED;
    }
    const { pluginId, roomId, key } = input;
    const channel = this.registry.get(pluginId, input.channel);
    if (!channel) {
      return UNAVAILABLE;
    }
    if (!fitsScope(channel, input)) {
      return DENIED;
    }

    const room = roomId === undefined ? null : await this.visibleRoom(user.userId, roomId);
    if (roomId !== undefined && !(room && admits(channel, pluginId, room))) {
      return DENIED;
    }

    const granted = await this.authorize(pluginId, channel, {
      user,
      room: room && toPluginReqRoom(room),
      key: key ?? null,
    });
    // The plugin may have stopped meanwhile; its sockets were evicted before this one joined.
    if (this.registry.get(pluginId, input.channel) !== channel) {
      return UNAVAILABLE;
    }
    return granted ? { ok: true } : DENIED;
  }

  async publish(pluginId: string, input: PluginChannelPublishInput): Promise<void> {
    const parsed = pluginChannelEventSchema.safeParse({
      type: "plugin.channel.event",
      ...this.addressOf(pluginId, input),
      event: input.event,
      data: input.data,
    });
    if (!parsed.success) {
      throw new AppException(ErrorCode.VALIDATION_FAILED, {
        detail:
          "Plugin event needs a dot-separated lowercase event name of at most 64 characters and data as a JSON object of at most 65536 bytes.",
      });
    }
    this.realtime.emitPluginChannelEvent(parsed.data);
  }

  async kick(pluginId: string, input: PluginChannelKickInput): Promise<void> {
    const address = this.addressOf(pluginId, input);
    if (typeof input.userId !== "string" || input.userId.length === 0) {
      throw new AppException(ErrorCode.VALIDATION_FAILED, { detail: "userId is required." });
    }
    await this.realtime.kickFromPluginChannel(address, input.userId);
  }

  async close(pluginId: string, input: PluginChannelCloseInput): Promise<void> {
    this.realtime.closePluginChannel(this.addressOf(pluginId, input));
  }

  async evict(pluginId: string): Promise<void> {
    await this.realtime.evictPluginChannels(pluginId);
  }

  /** The instance a plugin's own call targets; its input is untrusted worker data. */
  private addressOf(
    pluginId: string,
    input: PluginChannelTarget & { channel: string },
  ): PluginChannelAddress {
    const parsed = pluginChannelSubscribeSchema.safeParse({
      pluginId,
      channel: input.channel,
      roomId: input.roomId,
      key: input.key,
    });
    const channel = parsed.success ? this.registry.get(pluginId, parsed.data.channel) : undefined;
    if (!parsed.success || !channel || !fitsScope(channel, parsed.data)) {
      throw new AppException(ErrorCode.VALIDATION_FAILED, {
        detail:
          "Unknown channel or invalid target: a room-scoped channel needs roomId, any other needs key and no roomId.",
      });
    }
    const { roomId, key } = parsed.data;
    return { pluginId, channel: parsed.data.channel, roomId: roomId ?? null, key: key ?? null };
  }

  /** Authenticated again on every subscribe, so a revoked or expired session gets nothing new. */
  private async signedInUser(rawToken: string): Promise<AuthUser | null> {
    try {
      const session = await this.sessions.authenticate(rawToken, { slideIdle: false });
      if (session.passwordExpired || session.emailVerificationPending) {
        return null;
      }
      return { userId: session.userId, email: session.email, role: session.role };
    } catch (error) {
      if (error instanceof AppException && error.code === ErrorCode.UNAUTHORIZED) {
        return null;
      }
      throw error;
    }
  }

  private async visibleRoom(userId: string, roomId: string): Promise<VisibleRoom | null> {
    try {
      return await loadVisibleRoom(this.prisma, userId, roomId);
    } catch (error) {
      if (error instanceof AppException && error.code === ErrorCode.ROOM_NOT_FOUND) {
        return null;
      }
      throw error;
    }
  }

  private async authorize(
    pluginId: string,
    channel: PluginChannelDefinition,
    ctx: PluginChannelAuthorizeCtx,
  ): Promise<boolean> {
    if (!channel.authorize) {
      return true;
    }
    try {
      return (await channel.authorize(ctx)) === true;
    } catch (error) {
      this.logger.warn(
        `[plugin:${pluginId}] authorize of channel ${channel.name} failed: ${String(error)}`,
      );
      return false;
    }
  }
}

function fitsScope(
  channel: PluginChannelDefinition,
  { roomId, key }: PluginChannelTarget,
): boolean {
  return channel.scope === "room"
    ? roomId !== undefined
    : roomId === undefined && key !== undefined;
}

function admits(channel: PluginChannelDefinition, pluginId: string, room: VisibleRoom): boolean {
  const kindAccepted = !channel.roomKinds || channel.roomKinds.includes(room.kind);
  return kindAccepted && (room.kind !== "PLUGIN" || room.pluginId === pluginId);
}
