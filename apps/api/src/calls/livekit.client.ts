import { type CallConnection } from "@abinest/contracts";
import { Logger } from "@nestjs/common";
import {
  AccessToken,
  RoomServiceClient,
  TrackSource,
  TwirpError,
  WebhookReceiver,
} from "livekit-server-sdk";

import { type AppConfigService } from "../config/app-config.service";

export const LIVEKIT_CLIENT = Symbol("LIVEKIT_CLIENT");

const CALL_TOKEN_TTL_SECONDS = 600;
const MEDIA_ROOM_PREFIX = "call_";

export function mediaRoomName(callId: string): string {
  return `${MEDIA_ROOM_PREFIX}${callId}`;
}

export function callIdFromMediaRoom(roomName: string): string | null {
  return roomName.startsWith(MEDIA_ROOM_PREFIX)
    ? roomName.slice(MEDIA_ROOM_PREFIX.length) || null
    : null;
}

/** Identifies one join, so a late report about an earlier one can be told apart. */
export function mediaSessionOf(joinedAt: Date): string {
  return joinedAt.toISOString();
}

export type MediaWebhookEvent = Awaited<ReturnType<WebhookReceiver["receive"]>>;

export interface LiveKitClient {
  createConnection(callId: string, userId: string, joinedAt: Date): Promise<CallConnection>;
  removeParticipant(callId: string, userId: string): Promise<void>;
  listRoomNames(): Promise<string[]>;
  receiveWebhook(rawBody: string, authorization: string | undefined): Promise<MediaWebhookEvent>;
}

/** Reads the LiveKit config per call, so it can be constructed while calls are not configured. */
export class LiveKitServerClient implements LiveKitClient {
  private readonly logger = new Logger(LiveKitServerClient.name);

  constructor(private readonly config: AppConfigService) {}

  async createConnection(callId: string, userId: string, joinedAt: Date): Promise<CallConnection> {
    const { apiKey, apiSecret } = this.config.liveKit;
    const token = new AccessToken(apiKey, apiSecret, {
      identity: userId,
      ttl: CALL_TOKEN_TTL_SECONDS,
      metadata: mediaSessionOf(joinedAt),
    });
    token.addGrant({
      roomJoin: true,
      room: mediaRoomName(callId),
      canSubscribe: true,
      canPublish: true,
      canPublishSources: [
        TrackSource.MICROPHONE,
        TrackSource.CAMERA,
        TrackSource.SCREEN_SHARE,
        TrackSource.SCREEN_SHARE_AUDIO,
      ],
      canPublishData: false,
      canUpdateOwnMetadata: false,
    });
    return { token: await token.toJwt() };
  }

  async removeParticipant(callId: string, userId: string): Promise<void> {
    const { url, apiKey, apiSecret } = this.config.liveKit;
    try {
      await new RoomServiceClient(url, apiKey, apiSecret).removeParticipant(
        mediaRoomName(callId),
        userId,
      );
    } catch (error) {
      // Other 4xx answers mean a wrong key or request, which must not pass silently.
      if (error instanceof TwirpError && error.status < 500 && error.status !== 404) {
        throw error;
      }
      this.logger.warn({ error, callId, userId }, "Could not remove a media participant");
    }
  }

  async listRoomNames(): Promise<string[]> {
    const { url, apiKey, apiSecret } = this.config.liveKit;
    const rooms = await new RoomServiceClient(url, apiKey, apiSecret).listRooms();
    return rooms.map((room) => room.name);
  }

  async receiveWebhook(
    rawBody: string,
    authorization: string | undefined,
  ): Promise<MediaWebhookEvent> {
    const { apiKey, apiSecret } = this.config.liveKit;
    return new WebhookReceiver(apiKey, apiSecret).receive(rawBody, authorization);
  }
}
