import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  acceptCallSchema,
  CALL_MISSED_NOTIFICATION_TYPE,
  callConnectionSchema,
  callLiveListSchema,
  callMissedNotificationDataSchema,
  callViewSchema,
  joinCallSchema,
  messageCallSchema,
  startCallResponseSchema,
} from "../../src/calls/calls.schema";

const ada = { id: "u1", email: "ada@example.com", name: "Ada", avatarUpdatedAt: null };
const bora = { id: "u2", email: "bora@example.com", name: null, avatarUpdatedAt: null };

const call = {
  id: "c1",
  roomId: "r1",
  roomKind: "PRIVATE",
  status: "RINGING",
  outcome: null,
  callerId: "u1",
  ringExpiresAt: "2026-01-02T00:00:30.000Z",
  answeredAt: null,
  endedAt: null,
  createdAt: "2026-01-02T00:00:00.000Z",
  updatedAt: "2026-01-02T00:00:00.000Z",
  participants: [
    { user: ada, state: "JOINED", joinedAt: "2026-01-02T00:00:00.000Z", leftAt: null },
    { user: bora, state: "RINGING", joinedAt: null, leftAt: null },
  ],
};

const connection = { token: "jwt" };

describe("callViewSchema", () => {
  it("accepts a ringing call", () => {
    assert.equal(callViewSchema.safeParse(call).success, true);
  });

  it("accepts only a private or group room kind", () => {
    assert.equal(callViewSchema.safeParse({ ...call, roomKind: "GROUP" }).success, true);
    assert.equal(callViewSchema.safeParse({ ...call, roomKind: "CHAT" }).success, false);
    assert.equal(callViewSchema.safeParse({ ...call, roomKind: undefined }).success, false);
  });

  it("requires an update time", () => {
    assert.equal(callViewSchema.safeParse({ ...call, updatedAt: undefined }).success, false);
    assert.equal(callViewSchema.safeParse({ ...call, updatedAt: null }).success, false);
  });

  it("rejects an unknown status, outcome or participant state", () => {
    const [first] = call.participants;
    assert.equal(callViewSchema.safeParse({ ...call, status: "BUSY" }).success, false);
    assert.equal(callViewSchema.safeParse({ ...call, outcome: "FAILED" }).success, false);
    assert.equal(
      callViewSchema.safeParse({ ...call, participants: [{ ...first, state: "BUSY" }] }).success,
      false,
    );
  });

  it("rejects media credentials and participant presence", () => {
    const [first] = call.participants;
    assert.equal(callViewSchema.safeParse({ ...call, connection }).success, false);
    assert.equal(
      callViewSchema.safeParse({ ...call, participants: [{ ...first, presence: "OFFLINE" }] })
        .success,
      false,
    );
  });

  it("drops availability from a participant's user", () => {
    const parsed = callViewSchema.parse({
      ...call,
      participants: [{ ...call.participants[0], user: { ...ada, availability: "INVISIBLE" } }],
    });
    assert.equal("availability" in parsed.participants[0]!.user, false);
  });
});

describe("call responses", () => {
  it("accepts a call with its media connection", () => {
    assert.equal(startCallResponseSchema.safeParse({ call, connection }).success, true);
    assert.equal(startCallResponseSchema.safeParse({ call }).success, false);
    assert.equal(callConnectionSchema.safeParse({ ...connection, token: "" }).success, false);
  });

  it("rejects a media server address in the connection", () => {
    const addressed = { ...connection, url: "wss://chat.example.com/livekit" };
    assert.equal(callConnectionSchema.safeParse(addressed).success, false);
  });

  it("parses the live list", () => {
    assert.equal(callLiveListSchema.safeParse({ calls: [] }).success, true);
    assert.equal(callLiveListSchema.safeParse({ calls: [call] }).success, true);
  });
});

describe("acceptCallSchema", () => {
  it("accepts an empty body or a boolean endActive", () => {
    assert.equal(acceptCallSchema.safeParse({}).success, true);
    assert.equal(acceptCallSchema.safeParse({ endActive: true }).success, true);
  });

  it("rejects other fields and non-boolean values", () => {
    assert.equal(acceptCallSchema.safeParse({ endActive: "true" }).success, false);
    assert.equal(acceptCallSchema.safeParse({ userId: "u2" }).success, false);
  });
});

describe("joinCallSchema", () => {
  it("takes the same body as accept", () => {
    assert.equal(joinCallSchema, acceptCallSchema);
  });
});

describe("messageCallSchema", () => {
  const summary = {
    id: "c1",
    outcome: "MISSED",
    callerId: "u1",
    answeredAt: null,
    endedAt: "2026-01-02T00:00:30.000Z",
  };

  it("accepts an unanswered call", () => {
    assert.equal(messageCallSchema.safeParse(summary).success, true);
  });

  it("requires an outcome and an end time", () => {
    assert.equal(messageCallSchema.safeParse({ ...summary, outcome: null }).success, false);
    assert.equal(messageCallSchema.safeParse({ ...summary, endedAt: null }).success, false);
  });
});

describe("missed call notification", () => {
  const data = {
    callId: "c1",
    roomId: "r1",
    callerId: "u1",
    callerName: null,
    callerEmail: "ada@example.com",
  };

  it("uses the call.missed type", () => {
    assert.equal(CALL_MISSED_NOTIFICATION_TYPE, "call.missed");
  });

  it("accepts a payload with or without the room fields", () => {
    assert.deepEqual(callMissedNotificationDataSchema.parse(data), data);
    for (const room of [
      { roomKind: "GROUP", roomName: "Project Team" },
      { roomKind: "PRIVATE", roomName: null },
    ]) {
      const payload = { ...data, ...room };
      assert.deepEqual(callMissedNotificationDataSchema.parse(payload), payload);
    }
    assert.equal(
      callMissedNotificationDataSchema.safeParse({ ...data, roomKind: "CHAT" }).success,
      false,
    );
  });

  it("accepts a nameless caller and requires the email", () => {
    assert.equal(callMissedNotificationDataSchema.safeParse(data).success, true);
    assert.equal(
      callMissedNotificationDataSchema.safeParse({ ...data, callerEmail: "" }).success,
      false,
    );
  });
});
