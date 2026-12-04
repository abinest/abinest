import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { realtimeEventSchema } from "../../src/realtime/realtime.schema";

const call = {
  id: "c1",
  roomId: "r1",
  roomKind: "PRIVATE",
  status: "ENDED",
  outcome: "DECLINED",
  callerId: "u1",
  ringExpiresAt: "2026-01-02T00:00:30.000Z",
  answeredAt: null,
  endedAt: "2026-01-02T00:00:10.000Z",
  createdAt: "2026-01-02T00:00:00.000Z",
  updatedAt: "2026-01-02T00:00:10.000Z",
  participants: [],
};

describe("call.updated realtime event", () => {
  it("is part of the realtime event union", () => {
    assert.equal(realtimeEventSchema.safeParse({ type: "call.updated", call }).success, true);
  });

  it("rejects an event without a valid call view", () => {
    assert.equal(realtimeEventSchema.safeParse({ type: "call.updated" }).success, false);
    assert.equal(
      realtimeEventSchema.safeParse({ type: "call.updated", call: { ...call, status: "BUSY" } })
        .success,
      false,
    );
  });
});
