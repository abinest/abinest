import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { notifyInputSchema } from "../../src/notification/notification.schema";

const input = {
  userId: "user-1",
  type: "message.mentioned",
  title: "Alice mentioned you",
  body: "Alice mentioned you in a message.",
};

describe("notifyInputSchema", () => {
  it("accepts a notification without channels", () => {
    assert.deepEqual(notifyInputSchema.parse(input), input);
  });

  it("drops a channels field a caller still passes", () => {
    const parsed = notifyInputSchema.parse({ ...input, channels: ["email", "sms"] });

    assert.equal("channels" in parsed, false);
  });

  it("still requires the recipient and the text", () => {
    assert.equal(notifyInputSchema.safeParse({ ...input, userId: "" }).success, false);
    assert.equal(notifyInputSchema.safeParse({ ...input, title: "" }).success, false);
    assert.equal(notifyInputSchema.safeParse({ ...input, body: "" }).success, false);
  });
});
