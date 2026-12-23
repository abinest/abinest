import assert from "node:assert/strict";
import { it } from "node:test";

import { warnDeprecated } from "../../src/lib/plugin-deprecation.ts";

it("warns once per plugin and function", (t) => {
  const warn = t.mock.method(console, "warn", () => undefined);

  warnDeprecated("hello", "avatarUrl", "0.4.0 Use `avatar`.");
  warnDeprecated("hello", "avatarUrl", "0.4.0 Use `avatar`.");
  warnDeprecated("other", "avatarUrl", "0.4.0 Use `avatar`.");
  warnDeprecated("hello", "api.get", "0.5.0 Use `api.fetch`.");
  warnDeprecated("hello", "avatarUrl", "0.4.0 Use `avatar`.");

  assert.deepEqual(
    warn.mock.calls.map((call) => call.arguments),
    [
      ["plugin hello calls the deprecated avatarUrl: 0.4.0 Use `avatar`."],
      ["plugin other calls the deprecated avatarUrl: 0.4.0 Use `avatar`."],
      ["plugin hello calls the deprecated api.get: 0.5.0 Use `api.fetch`."],
    ],
  );
});
