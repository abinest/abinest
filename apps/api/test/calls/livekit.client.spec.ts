import { createServer, type Server } from "node:http";
import { type AddressInfo } from "node:net";

import { callConnectionSchema } from "@abinest/contracts";
import { Logger } from "@nestjs/common";
import { TokenVerifier } from "livekit-server-sdk";

import { LiveKitServerClient } from "../../src/calls/livekit.client";
import { type AppConfigService } from "../../src/config/app-config.service";

const apiKey = "test-key";
const apiSecret = "s".repeat(32);

const client = new LiveKitServerClient({
  liveKit: { url: "http://livekit:7880", apiKey, apiSecret },
} as AppConfigService);

const joinedAt = new Date("2026-05-01T10:00:00.123Z");

async function claimsFor(callId: string, userId: string) {
  const { token } = await client.createConnection(callId, userId, joinedAt);
  return new TokenVerifier(apiKey, apiSecret).verify(token);
}

describe("LiveKitServerClient.createConnection", () => {
  it("hands out a token and no media server address", async () => {
    const connection = await client.createConnection("c1", "u1", joinedAt);

    expect(Object.keys(connection)).toEqual(["token"]);
    expect(callConnectionSchema.parse(connection)).toEqual(connection);
  });

  it("names the call's media room and the user as identity", async () => {
    const claims = await claimsFor("c1", "u1");

    expect(claims.sub).toBe("u1");
    expect(claims.iss).toBe(apiKey);
    expect(claims.video?.room).toBe("call_c1");
  });

  it("records the join time as participant metadata", async () => {
    const claims = await claimsFor("c1", "u1");

    expect(claims.metadata).toBe("2026-05-01T10:00:00.123Z");
  });

  it("grants microphone, camera and screen share publishing and subscribing, without data", async () => {
    const claims = await claimsFor("c1", "u1");

    expect(claims.video).toEqual({
      roomJoin: true,
      room: "call_c1",
      canSubscribe: true,
      canPublish: true,
      canPublishSources: ["microphone", "camera", "screen_share", "screen_share_audio"],
      canPublishData: false,
      canUpdateOwnMetadata: false,
    });
  });

  it("expires within 10 minutes", async () => {
    const before = Math.floor(Date.now() / 1000);

    const claims = await claimsFor("c1", "u1");

    expect(claims.exp).toBeGreaterThan(before);
    expect(claims.exp! - before).toBeLessThanOrEqual(601);
  });
});

describe("LiveKitServerClient.removeParticipant", () => {
  let server: Server;
  let url: string;
  let status = 200;
  const received: [string | undefined, unknown][] = [];
  const warn = jest.spyOn(Logger.prototype, "warn").mockImplementation(() => undefined);

  const clientAt = (address: string) =>
    new LiveKitServerClient({
      liveKit: { url: address, apiKey, apiSecret },
    } as AppConfigService);

  beforeAll(async () => {
    server = createServer((request, response) => {
      let body = "";
      request.on("data", (chunk: Buffer) => (body += chunk.toString()));
      request.on("end", () => {
        received.push([request.url, JSON.parse(body)]);
        response.writeHead(status, { "Content-Type": "application/json" });
        response.end(status === 200 ? "{}" : JSON.stringify({ code: "x", msg: "failed" }));
      });
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });

  afterAll(async () => {
    await new Promise((resolve) => server.close(resolve));
    warn.mockRestore();
  });

  beforeEach(() => {
    status = 200;
    received.length = 0;
    warn.mockClear();
  });

  it("removes the user from the call's media room", async () => {
    await clientAt(url).removeParticipant("c1", "u1");

    expect(received).toEqual([
      ["/twirp/livekit.RoomService/RemoveParticipant", { room: "call_c1", identity: "u1" }],
    ]);
    expect(warn).not.toHaveBeenCalled();
  });

  it.each([404, 503])("logs and ignores a %i answer", async (code) => {
    status = code;

    await expect(clientAt(url).removeParticipant("c1", "u1")).resolves.toBeUndefined();

    expect(warn).toHaveBeenCalledTimes(1);
  });

  it("logs and ignores an unreachable server", async () => {
    // Port 1 is privileged and unused, so the connection is refused.
    const unreachable = clientAt("http://127.0.0.1:1");

    await expect(unreachable.removeParticipant("c1", "u1")).resolves.toBeUndefined();

    expect(warn).toHaveBeenCalledTimes(1);
  });

  it("surfaces a rejected key", async () => {
    status = 401;

    await expect(clientAt(url).removeParticipant("c1", "u1")).rejects.toMatchObject({
      status: 401,
    });
  });
});

describe("LiveKitServerClient.receiveWebhook", () => {
  it("rejects a body without a valid signature", async () => {
    await expect(client.receiveWebhook("{}", undefined)).rejects.toThrow();
    await expect(client.receiveWebhook("{}", "not-a-jwt")).rejects.toThrow();
  });
});
