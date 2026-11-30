import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { publicInstanceInfoSchema } from "../../src/system/public-info.schema";

describe("public instance info", () => {
  it("accepts only the application name", () => {
    assert.equal(publicInstanceInfoSchema.safeParse({ appName: "Acme Chat" }).success, true);
    for (const body of [
      {},
      { appName: "" },
      { appName: "a".repeat(61) },
      { appName: "Acme", version: "1.2.3" },
    ]) {
      assert.equal(publicInstanceInfoSchema.safeParse(body).success, false, JSON.stringify(body));
    }
  });
});
