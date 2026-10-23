import {
  ErrorCode,
  roomSubscribeAckSchema,
  roomSubscribeErrorSchema,
  roomSubscribeSchema,
  roomUnsubscribeSchema,
} from "@app/contracts";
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

import { RealtimePublisher } from "./realtime.publisher";

type AuthedSocket = Socket & {
  data: {
    userId?: string;
  };
};

@WebSocketGateway({
  namespace: "/rooms",
  path: "/socket.io",
  cors: { origin: true, credentials: true },
})
export class RoomsGateway implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect {
  private readonly logger = new Logger(RoomsGateway.name);

  @WebSocketServer()
  server!: Server;

  constructor(
    private readonly sessions: SessionService,
    private readonly prisma: PrismaService,
    private readonly publisher: RealtimePublisher,
    private readonly config: AppConfigService,
  ) {}

  async afterInit(server: Server): Promise<void> {
    this.publisher.bind(server);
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
      client.data.userId = session.userId;
      await client.join(this.publisher.userChannel(session.userId));
    } catch {
      client.disconnect(true);
    }
  }

  handleDisconnect(_client: AuthedSocket): void {
    // No expiry timer to clear — session idle is enforced on the next HTTP/WS auth.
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
    try {
      await loadVisibleRoom(this.prisma, userId, input.roomId);
    } catch (error) {
      if (error instanceof AppException && error.code === ErrorCode.ROOM_NOT_FOUND) {
        return roomSubscribeErrorSchema.parse({ roomId: input.roomId, code: "ROOM_NOT_FOUND" });
      }
      throw error;
    }

    await client.join(this.publisher.roomChannel(input.roomId));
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
