import {
  ErrorCode,
  pluginChannelSubscribeSchema,
  pluginChannelUnsubscribeSchema,
  presenceWatchAckSchema,
  presenceWatchErrorSchema,
  presenceWatchSchema,
  roomSubscribeAckSchema,
  roomSubscribeErrorSchema,
  roomSubscribeSchema,
  roomUnsubscribeSchema,
  type PluginChannelAck,
} from "@abinest/contracts";
import { Logger } from "@nestjs/common";
import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  OnGatewayDisconnect,
  OnGatewayInit,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from "@nestjs/websockets";
import { createAdapter } from "@socket.io/redis-adapter";
import Redis from "ioredis";
import { type Server, type Socket } from "socket.io";

import { SID_COOKIE } from "../auth/auth-cookies";
import { SessionService } from "../auth/session.service";
import { AppException } from "../common/errors/app.exception";
import { AppConfigService } from "../config/app-config.service";
import { PrismaService } from "../prisma/prisma.service";
import { loadVisibleRoom } from "../rooms/room-access";

import { PluginChannelAccess } from "./plugin-channel-access";
import { pluginChannelName, pluginIndexName } from "./plugin-channel-names";
import { PRESENCE_SESSION_RECHECK_MS, PresenceService } from "./presence.service";
import { RealtimePublisher } from "./realtime.publisher";

type AuthedSocket = Socket & {
  pendingPluginChannels?: Map<string, symbol>;
  data: {
    userId?: string;
    sessionId?: string;
    rawToken?: string;
    watchedUserIds?: string[];
    recheckTimer?: ReturnType<typeof setInterval>;
  };
};

@WebSocketGateway({
  namespace: "/rooms",
  path: "/socket.io",
  cors: { origin: true, credentials: true },
  // Socket.IO would otherwise close a signaling upgrade after a second; the web edge ends the rest.
  destroyUpgrade: false,
})
export class RoomsGateway implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect {
  private readonly logger = new Logger(RoomsGateway.name);

  @WebSocketServer()
  server!: Server;

  constructor(
    private readonly sessions: SessionService,
    private readonly prisma: PrismaService,
    private readonly publisher: RealtimePublisher,
    private readonly presence: PresenceService,
    private readonly config: AppConfigService,
    private readonly pluginChannels: PluginChannelAccess,
  ) {}

  async afterInit(server: Server): Promise<void> {
    this.publisher.bind(server);
    this.presence.bind(server);
    this.sessions.onSessionsRevoked((sessionIds) => this.presence.disconnectSessions(sessionIds));

    if (!this.config.realtimeRedisEnabled) {
      return;
    }

    const url = this.config.realtimeRedisUrl;
    const pubClient = new Redis(url);
    const subClient = pubClient.duplicate();
    server.adapter(createAdapter(pubClient, subClient));
    this.logger.log("Socket.IO Redis adapter enabled");
  }

  async handleConnection(client: AuthedSocket): Promise<void> {
    try {
      const raw = this.extractSid(client);
      const session = await this.sessions.authenticate(raw);
      if (session.passwordExpired || session.emailVerificationPending) {
        client.disconnect(true);
        return;
      }
      client.data.userId = session.userId;
      client.data.sessionId = session.sessionId;
      client.data.rawToken = raw;
      client.data.watchedUserIds = [];
      await client.join(this.publisher.userChannel(session.userId));
      this.scheduleSessionRecheck(client);
      this.presence.onOccupancyUp(session.userId);
    } catch {
      client.disconnect(true);
    }
  }

  async handleDisconnect(client: AuthedSocket): Promise<void> {
    this.clearSessionRecheck(client);
    const userId = client.data.userId;
    if (!userId) {
      return;
    }
    if (!(await this.presence.isOccupied(userId))) {
      this.presence.onOccupancyDown(userId);
    }
  }

  @SubscribeMessage("presence.watch")
  async watchPresence(
    @ConnectedSocket() client: AuthedSocket,
    @MessageBody() body: unknown,
  ): Promise<unknown> {
    if (!client.data.userId) {
      return presenceWatchErrorSchema.parse({ code: "VALIDATION_FAILED" });
    }

    const parsed = presenceWatchSchema.safeParse(body);
    if (!parsed.success) {
      // Leave the previous watch set unchanged on validation failure.
      return presenceWatchErrorSchema.parse({ code: "VALIDATION_FAILED" });
    }

    const nextIds = parsed.data.userIds;
    const previousIds = client.data.watchedUserIds ?? [];

    for (const userId of previousIds) {
      await client.leave(this.presence.presenceChannel(userId));
    }
    for (const userId of nextIds) {
      await client.join(this.presence.presenceChannel(userId));
    }
    client.data.watchedUserIds = nextIds;

    const statuses = await this.presence.snapshot(nextIds);
    return presenceWatchAckSchema.parse({ statuses });
  }

  @SubscribeMessage("room.subscribe")
  async subscribe(
    @ConnectedSocket() client: AuthedSocket,
    @MessageBody() body: unknown,
  ): Promise<unknown> {
    const userId = client.data.userId;
    if (!userId) {
      return roomSubscribeErrorSchema.parse({
        roomId:
          typeof body === "object" && body && "roomId" in body
            ? String((body as { roomId: unknown }).roomId)
            : "",
        code: "ROOM_NOT_FOUND",
      });
    }

    const input = roomSubscribeSchema.parse(body);
    if (!(await this.canSee(userId, input.roomId))) {
      return roomSubscribeErrorSchema.parse({ roomId: input.roomId, code: "ROOM_NOT_FOUND" });
    }

    await client.join(this.publisher.roomChannel(input.roomId));
    // A removal committed between the check and the join would otherwise leave the socket subscribed.
    if (!(await this.canSee(userId, input.roomId))) {
      await client.leave(this.publisher.roomChannel(input.roomId));
      return roomSubscribeErrorSchema.parse({ roomId: input.roomId, code: "ROOM_NOT_FOUND" });
    }
    return roomSubscribeAckSchema.parse({ roomId: input.roomId, ok: true });
  }

  @SubscribeMessage("room.unsubscribe")
  async unsubscribe(
    @ConnectedSocket() client: AuthedSocket,
    @MessageBody() body: unknown,
  ): Promise<{ roomId: string; ok: true }> {
    const input = roomUnsubscribeSchema.parse(body);
    await client.leave(this.publisher.roomChannel(input.roomId));
    return { roomId: input.roomId, ok: true };
  }

  @SubscribeMessage("plugin.channel.subscribe")
  async subscribePluginChannel(
    @ConnectedSocket() client: AuthedSocket,
    @MessageBody() body: unknown,
  ): Promise<PluginChannelAck> {
    const { userId, rawToken } = client.data;
    const parsed = pluginChannelSubscribeSchema.safeParse(body);
    if (!userId || !rawToken || !parsed.success) {
      return { ok: false, reason: "denied" };
    }
    const { pluginId, channel, roomId, key } = parsed.data;
    const name = pluginChannelName({
      pluginId,
      channel,
      roomId: roomId ?? null,
      key: key ?? null,
    });

    // An unsubscribe drops the ticket, which cancels every subscribe of the channel still waiting.
    const pending = (client.pendingPluginChannels ??= new Map<string, symbol>());
    const ticket = pending.get(name) ?? Symbol(name);
    pending.set(name, ticket);
    const decision = await this.pluginChannels.decide(rawToken, parsed.data);
    if (!decision.ok) {
      return decision;
    }
    // Socket.IO lets a disconnected socket join, and nothing would remove it again.
    if (client.disconnected || pending.get(name) !== ticket) {
      return { ok: false, reason: "denied" };
    }

    await client.join([name, pluginIndexName(pluginId)]);
    const visible = roomId === undefined || (await this.canSee(userId, roomId));
    if (!visible) {
      await client.leave(name);
      return { ok: false, reason: "denied" };
    }
    return decision;
  }

  @SubscribeMessage("plugin.channel.unsubscribe")
  async unsubscribePluginChannel(
    @ConnectedSocket() client: AuthedSocket,
    @MessageBody() body: unknown,
  ): Promise<PluginChannelAck> {
    const parsed = pluginChannelUnsubscribeSchema.safeParse(body);
    if (!parsed.success) {
      return { ok: false, reason: "denied" };
    }
    const { pluginId, channel, roomId, key } = parsed.data;
    const name = pluginChannelName({
      pluginId,
      channel,
      roomId: roomId ?? null,
      key: key ?? null,
    });
    client.pendingPluginChannels?.delete(name);
    await client.leave(name);
    return { ok: true };
  }

  private async canSee(userId: string, roomId: string): Promise<boolean> {
    try {
      await loadVisibleRoom(this.prisma, userId, roomId);
      return true;
    } catch (error) {
      if (error instanceof AppException && error.code === ErrorCode.ROOM_NOT_FOUND) {
        return false;
      }
      throw error;
    }
  }

  /** Periodic no-slide re-check so a quiet tab cannot keep an idle-dead session. */
  private scheduleSessionRecheck(client: AuthedSocket): void {
    this.clearSessionRecheck(client);
    const raw = client.data.rawToken;
    if (!raw) {
      return;
    }
    client.data.recheckTimer = setInterval(() => {
      void this.sessions
        .authenticate(raw, { slideIdle: false })
        .then((session) => {
          if (session.passwordExpired || session.emailVerificationPending) {
            client.disconnect(true);
          }
        })
        .catch(() => {
          client.disconnect(true);
        });
    }, PRESENCE_SESSION_RECHECK_MS);
  }

  private clearSessionRecheck(client: AuthedSocket): void {
    if (client.data.recheckTimer) {
      clearInterval(client.data.recheckTimer);
      client.data.recheckTimer = undefined;
    }
  }

  /** Reads the sid cookie only — ignores handshake.auth.token and Authorization. */
  private extractSid(client: Socket): string | undefined {
    const header = client.handshake.headers.cookie;
    if (typeof header !== "string" || header.length === 0) {
      return undefined;
    }
    for (const part of header.split(";")) {
      const trimmed = part.trim();
      const eq = trimmed.indexOf("=");
      if (eq <= 0) {
        continue;
      }
      const name = trimmed.slice(0, eq);
      if (name === SID_COOKIE) {
        return decodeURIComponent(trimmed.slice(eq + 1));
      }
    }
    return undefined;
  }
}
