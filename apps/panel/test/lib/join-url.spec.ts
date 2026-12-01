import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { createMemoryHistory, createRouter } from "vue-router";

import { joinTokenFromRedirect, joinUrl } from "../../src/lib/join-url.ts";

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

describe("joinTokenFromRedirect", () => {
  it("reads the token of a join screen redirect", () => {
    assert.equal(joinTokenFromRedirect("/join/abc_-123"), "abc_-123");
    assert.equal(joinTokenFromRedirect("/join/abc123/"), "abc123");
    assert.equal(joinTokenFromRedirect("/join/abc123?ref=mail#top"), "abc123");
    assert.equal(joinTokenFromRedirect("/join/a%20c"), "a c");
  });

  it("rejects every other redirect", () => {
    for (const redirect of [
      undefined,
      null,
      ["/join/abc"],
      "",
      "/",
      "/join",
      "/join/",
      "/join/abc/extra",
      "/projects/join/abc",
      "//evil.example.com/join/abc",
      "https://evil.example.com/join/abc",
      "/join/%E0%A4%A",
      `/join/${"a".repeat(257)}`,
    ]) {
      assert.equal(joinTokenFromRedirect(redirect), null, String(redirect));
    }
  });
});
