import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { createMemoryHistory, createRouter } from "vue-router";

import { joinUrl } from "../../src/lib/join-url.ts";

const router = createRouter({
  history: createMemoryHistory(),
  routes: [{ path: "/join/:token", name: "project-join", component: {} }],
});

describe("joinUrl", () => {
  it("builds the absolute join address for a token", () => {
    assert.equal(
      joinUrl(router, "abc123", "https://panel.example.com"),
      "https://panel.example.com/join/abc123",
    );
  });

  it("encodes characters that are unsafe in a path segment", () => {
    assert.equal(
      joinUrl(router, "a/b c", "https://panel.example.com"),
      "https://panel.example.com/join/a%2Fb%20c",
    );
  });
});
