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

import { AccessTokenValidator } from "../auth/access-token.validator";
import { AppException } from "../common/errors/app.exception";
import { AppConfigService } from "../config/app-config.service";
import { PrismaService } from "../prisma/prisma.service";
import { loadVisibleRoom } from "../rooms/room-access";

import { RealtimePublisher } from "./realtime.publisher";

type AuthedSocket = Socket & {
  data: {
    userId?: string;
    expiryTimer?: ReturnType<typeof setTimeout>;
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
    private readonly tokens: AccessTokenValidator,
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
      const token = this.extractToken(client);
      const user = await this.tokens.validate(token);
      client.data.userId = user.userId;
      await client.join(this.publisher.userChannel(user.userId));

      if (user.exp) {
        const ms = user.exp * 1000 - Date.now();
        if (ms <= 0) {
          client.disconnect(true);
          return;
        }
        client.data.expiryTimer = setTimeout(() => client.disconnect(true), ms);
      }
    } catch {
      client.disconnect(true);
    }
  }

  handleDisconnect(client: AuthedSocket): void {
    if (client.data.expiryTimer) {
      clearTimeout(client.data.expiryTimer);
    }
  }

  @SubscribeMessage("room.subscribe")
  async subscribe(
    @ConnectedSocket() client: AuthedSocket,
    @MessageBody() body: unknown,
  ): Promise<unknown> {
    const userId = client.data.userId;
    if (!userId) {
      return roomSubscribeErrorSchema.parse({
        roomId: typeof body === "object" && body && "roomId" in body ? String((body as { roomId: unknown }).roomId) : "",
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

  private extractToken(client: Socket): string | undefined {
    const auth = client.handshake.auth as { token?: unknown } | undefined;
    if (typeof auth?.token === "string" && auth.token.length > 0) {
      return auth.token;
    }
    const header = client.handshake.headers.authorization;
    if (typeof header === "string" && header.startsWith("Bearer ")) {
      return header.slice("Bearer ".length);
    }
    return undefined;
  }
}
