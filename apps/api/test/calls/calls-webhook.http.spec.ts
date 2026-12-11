import { ErrorCode } from "@abinest/contracts";
import { type INestApplication } from "@nestjs/common";
import request from "supertest";

import { mockDeriveKey } from "../config/mock-derive-key";

import { createWebhookApp } from "./calls-webhook.app";
import {
  participantJoined,
  participantLeft,
  postWebhook,
  roomFinished,
  signWebhook,
  WEBHOOK_PATH,
} from "./livekit-webhook.fixture";

jest.mock("../../src/prisma/prisma.service", () => ({
  PrismaService: class PrismaService {},
}));
// The real service pulls in ESM-only mail dependencies that this suite does not load.
jest.mock("../../src/notification/notification.service", () => ({
  NotificationService: class NotificationService {},
}));

describe("LiveKit webhook HTTP", () => {
  let app: INestApplication;

  const apiKey = "webhook-key";
  const apiSecret = "s".repeat(32);
  const calls = { handleMediaEvent: jest.fn() };
  const config = {
    callsConfigured: true,
    liveKit: { url: "http://livekit:7880", apiKey, apiSecret },
    isProduction: true,
    deriveKey: mockDeriveKey("x".repeat(32)),
    corsOrigins: [],
  };
  const body = participantLeft("c1", "u1");

  beforeAll(async () => {
    app = await createWebhookApp(calls, config);
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    jest.clearAllMocks();
    config.callsConfigured = true;
  });

  function post(payload: string, authorization?: string) {
    return postWebhook(app.getHttpServer(), payload, authorization);
  }

  it("accepts a signed event with no session or CSRF token", async () => {
    await post(body, await signWebhook(body, apiKey, apiSecret)).expect(200);

    expect(calls.handleMediaEvent).toHaveBeenCalledTimes(1);
    const [[event]] = calls.handleMediaEvent.mock.calls as [
      [{ event: string; room?: { name: string }; participant?: { identity: string } }],
    ];
    expect(event.event).toBe("participant_left");
    expect(event.room?.name).toBe("call_c1");
    expect(event.participant?.identity).toBe("u1");
  });

  it.each([
    ["participant_left", participantLeft("c1", "u1", "session-1"), "session-1"],
    ["participant_joined", participantJoined("c1", "u1", "session-1"), "session-1"],
    ["participant_left", participantLeft("c1", "u1"), ""],
  ])("passes %s on with the participant's metadata", async (name, payload, metadata) => {
    await post(payload, await signWebhook(payload, apiKey, apiSecret)).expect(200);

    expect(calls.handleMediaEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        event: name,
        participant: expect.objectContaining({ identity: "u1", metadata }) as unknown,
      }),
    );
  });

  it("passes room_finished on with the media room's name", async () => {
    const payload = roomFinished("c1");

    await post(payload, await signWebhook(payload, apiKey, apiSecret)).expect(200);

    expect(calls.handleMediaEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        event: "room_finished",
        room: expect.objectContaining({ name: "call_c1" }) as unknown,
      }),
    );
  });

  it.each([
    ["a missing signature", () => Promise.resolve(undefined)],
    ["a garbage signature", () => Promise.resolve("not-a-token")],
    ["another secret", () => signWebhook(body, apiKey, "z".repeat(32))],
    ["another key", () => signWebhook(body, "other-key", apiSecret)],
    ["a signature of another body", () => signWebhook("{}", apiKey, apiSecret)],
  ])("rejects %s with 401", async (_label, authorization) => {
    const response = await post(body, await authorization()).expect(401);

    expect(response.body).toMatchObject({ code: ErrorCode.UNAUTHORIZED });
    expect(calls.handleMediaEvent).not.toHaveBeenCalled();
  });

  it("rejects a correctly signed body sent as plain JSON", async () => {
    await request(app.getHttpServer() as never)
      .post(WEBHOOK_PATH)
      .set("Content-Type", "application/json")
      .set("Authorization", await signWebhook(body, apiKey, apiSecret))
      .send(body)
      .expect(401);

    expect(calls.handleMediaEvent).not.toHaveBeenCalled();
  });

  it("responds 404 while calls are disabled", async () => {
    config.callsConfigured = false;

    await post(body, await signWebhook(body, apiKey, apiSecret)).expect(404);

    expect(calls.handleMediaEvent).not.toHaveBeenCalled();
  });
});
