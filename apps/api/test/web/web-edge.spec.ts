import { type INestApplication, Logger } from "@nestjs/common";
import request from "supertest";

import { registerWebEdge } from "../../src/web/web-edge";
import { createWebhookApp } from "../calls/calls-webhook.app";
import { participantLeft, postWebhook, signWebhook } from "../calls/livekit-webhook.fixture";
import { mockDeriveKey } from "../config/mock-derive-key";

import { createPanelDir, INDEX_HTML, removePanelDir } from "./panel-app";

jest.mock("../../src/prisma/prisma.service", () => ({
  PrismaService: class PrismaService {},
}));
// The real service pulls in ESM-only mail dependencies that this suite does not load.
jest.mock("../../src/notification/notification.service", () => ({
  NotificationService: class NotificationService {},
}));

describe("web edge on a Nest application", () => {
  const apiKey = "webhook-key";
  const apiSecret = "s".repeat(32);
  const calls = { handleMediaEvent: jest.fn() };
  const body = participantLeft("c1", "u1");
  let dir: string;
  let app: INestApplication;

  beforeAll(async () => {
    jest.spyOn(Logger.prototype, "log").mockImplementation(() => undefined);
    dir = createPanelDir();
    const config = {
      callsConfigured: true,
      liveKit: { url: "http://livekit:7880", apiKey, apiSecret },
      isProduction: true,
      deriveKey: mockDeriveKey("x".repeat(32)),
      corsOrigins: [],
    };
    app = await createWebhookApp(calls, config, (nest) =>
      registerWebEdge(nest, { ...config, panelDir: dir }),
    );
  });

  afterAll(async () => {
    await app.close();
    removePanelDir(dir);
    jest.restoreAllMocks();
  });

  beforeEach(() => {
    calls.handleMediaEvent.mockClear();
  });

  it("still hands the webhook its raw body", async () => {
    await postWebhook(app.getHttpServer(), body, await signWebhook(body, apiKey, apiSecret)).expect(
      200,
    );

    expect(calls.handleMediaEvent).toHaveBeenCalledTimes(1);
  });

  it("still rejects an unsigned webhook", async () => {
    await postWebhook(app.getHttpServer(), body).expect(401);

    expect(calls.handleMediaEvent).not.toHaveBeenCalled();
  });

  it("serves the panel beside the API routes", async () => {
    const response = await request(app.getHttpServer() as never)
      .get("/")
      .expect(200);

    expect(response.text).toBe(INDEX_HTML);
  });
});
