import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { realtimeEventSchema } from "../../src/realtime/realtime.schema";

describe("notification realtime events", () => {
  for (const type of ["notification.created", "notification.read"]) {
    it(`parses ${type} with and without a notification type`, () => {
      const typed = { type, notificationType: "call.missed" };

      assert.deepEqual(realtimeEventSchema.parse(typed), typed);
      assert.deepEqual(realtimeEventSchema.parse({ type }), { type });
    });
  }

  it("rejects an unknown notification event type", () => {
    assert.equal(realtimeEventSchema.safeParse({ type: "notification.deleted" }).success, false);
  });

  it("rejects a non-string notification type", () => {
    assert.equal(
      realtimeEventSchema.safeParse({ type: "notification.read", notificationType: 1 }).success,
      false,
    );
  });
});
