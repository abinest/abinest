import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  allowedJoinTokenDurations,
  isJoinTokenDurationAllowed,
  JOIN_TOKEN_DURATION_MS,
  joinTokenDurationSchema,
} from "../../src/projects/join-token.schema";

describe("join token durations", () => {
  it("gives every duration its length", () => {
    assert.deepEqual(JOIN_TOKEN_DURATION_MS, {
      unlimited: null,
      "30d": 2_592_000_000,
      "7d": 604_800_000,
      "1d": 86_400_000,
      "1h": 3_600_000,
    });
  });

  it("offers the durations within each limit, longest first", () => {
    assert.deepEqual(allowedJoinTokenDurations("unlimited"), [
      "unlimited",
      "30d",
      "7d",
      "1d",
      "1h",
    ]);
    assert.deepEqual(allowedJoinTokenDurations("30d"), ["30d", "7d", "1d", "1h"]);
    assert.deepEqual(allowedJoinTokenDurations("7d"), ["7d", "1d", "1h"]);
    assert.deepEqual(allowedJoinTokenDurations("1d"), ["1d", "1h"]);
    assert.deepEqual(allowedJoinTokenDurations("1h"), ["1h"]);
  });

  it("treats unlimited as the longest duration", () => {
    for (const duration of joinTokenDurationSchema.options) {
      assert.equal(isJoinTokenDurationAllowed(duration, "unlimited"), true, duration);
      assert.equal(
        isJoinTokenDurationAllowed("unlimited", duration),
        duration === "unlimited",
        duration,
      );
    }
  });
});
