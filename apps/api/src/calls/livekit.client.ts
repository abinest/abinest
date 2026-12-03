import { type CallConnection } from "@abinest/contracts";
import { AccessToken, RoomServiceClient, TrackSource, WebhookReceiver } from "livekit-server-sdk";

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

export type MediaWebhookEvent = Awaited<ReturnType<WebhookReceiver["receive"]>>;

export interface LiveKitClient {
  createConnection(callId: string, userId: string): Promise<CallConnection>;
  listRoomNames(): Promise<string[]>;
  receiveWebhook(rawBody: string, authorization: string | undefined): Promise<MediaWebhookEvent>;
}

/** Reads the LiveKit config per call, so it can be constructed while calls are not configured. */
export class LiveKitServerClient implements LiveKitClient {
  constructor(private readonly config: AppConfigService) {}

  async createConnection(callId: string, userId: string): Promise<CallConnection> {
    const { apiKey, apiSecret } = this.config.liveKit;
    const token = new AccessToken(apiKey, apiSecret, {
      identity: userId,
      ttl: CALL_TOKEN_TTL_SECONDS,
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
