import { createHash } from "node:crypto";

import { AccessToken } from "livekit-server-sdk";
import request from "supertest";

export const WEBHOOK_PATH = "/api/v1/calls/livekit/webhook";

/** Signs a body the way the LiveKit server does: a token carrying the body's SHA-256. */
export async function signWebhook(
  body: string,
  apiKey: string,
  apiSecret: string,
): Promise<string> {
  const token = new AccessToken(apiKey, apiSecret);
  token.sha256 = createHash("sha256").update(body).digest("base64");
  return token.toJwt();
}

export function postWebhook(server: unknown, body: string, authorization?: string) {
  const call = request(server as never)
    .post(WEBHOOK_PATH)
    .set("Content-Type", "application/webhook+json");
  return (authorization ? call.set("Authorization", authorization) : call).send(body);
}

function participantEvent(
  event: string,
  callId: string,
  identity: string,
  metadata?: string,
): string {
  return JSON.stringify({
    event,
    room: { name: `call_${callId}` },
    participant: { identity, metadata },
  });
}

export function participantLeft(callId: string, identity: string, metadata?: string): string {
  return participantEvent("participant_left", callId, identity, metadata);
}

export function participantJoined(callId: string, identity: string, metadata?: string): string {
  return participantEvent("participant_joined", callId, identity, metadata);
}

export function roomFinished(callId: string): string {
  return JSON.stringify({ event: "room_finished", room: { name: `call_${callId}` } });
}
