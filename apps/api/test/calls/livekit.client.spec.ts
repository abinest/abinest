import { TokenVerifier } from "livekit-server-sdk";

import { LiveKitServerClient } from "../../src/calls/livekit.client";
import { type AppConfigService } from "../../src/config/app-config.service";

const apiKey = "test-key";
const apiSecret = "s".repeat(32);

const client = new LiveKitServerClient({
  liveKit: {
    url: "http://livekit:7880",
    publicUrl: "wss://chat.example.com/livekit",
    apiKey,
    apiSecret,
  },
} as AppConfigService);

async function claimsFor(callId: string, userId: string) {
  const { token } = await client.createConnection(callId, userId);
  return new TokenVerifier(apiKey, apiSecret).verify(token);
}

describe("LiveKitServerClient.createConnection", () => {
  it("hands out the public URL, not the internal one", async () => {
    const connection = await client.createConnection("c1", "u1");

    expect(connection.url).toBe("wss://chat.example.com/livekit");
  });

  it("names the call's media room and the user as identity", async () => {
    const claims = await claimsFor("c1", "u1");

    expect(claims.sub).toBe("u1");
    expect(claims.iss).toBe(apiKey);
    expect(claims.video?.room).toBe("call_c1");
  });

  it("grants audio publish and subscribe only", async () => {
    const claims = await claimsFor("c1", "u1");

    expect(claims.video).toEqual({
      roomJoin: true,
      room: "call_c1",
      canSubscribe: true,
      canPublish: true,
      canPublishSources: ["microphone"],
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

describe("LiveKitServerClient.receiveWebhook", () => {
  it("rejects a body without a valid signature", async () => {
    await expect(client.receiveWebhook("{}", undefined)).rejects.toThrow();
    await expect(client.receiveWebhook("{}", "not-a-jwt")).rejects.toThrow();
  });
});
