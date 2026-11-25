import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { messagePreview } from "../../src/messages/message-preview";

describe("messagePreview", () => {
  it("drops markdown marks", () => {
    assert.equal(messagePreview("**bold** and _it_ and `code`"), "bold and it and code");
    assert.equal(messagePreview("see [the docs](https://example.com)"), "see the docs");
    assert.equal(messagePreview("- one\n- two"), "one");
    assert.equal(messagePreview("1. first\n2. second"), "first");
  });

  it("keeps escaped characters as plain text", () => {
    assert.equal(messagePreview("a \\*star\\* &lt;b&gt;"), "a *star* <b>");
  });

  it("resolves mention labels and falls back to the id", () => {
    assert.equal(messagePreview("hi <mention:u1>", { u1: "Ada" }), "hi @Ada");
    assert.equal(messagePreview("hi <mention:u1>"), "hi @u1");
    assert.equal(messagePreview("hi <mention:u1>", { u1: "  " }), "hi @u1");
  });

  it("shows everyone and command tokens", () => {
    assert.equal(messagePreview("<mention:everyone> look"), "@everyone look");
    assert.equal(messagePreview("<command:hello> there"), "/hello there");
  });

  it("shows a plugin token as its embed kind", () => {
    const kinds = { cm3x: "poll" };
    assert.equal(messagePreview("Lunch? <plugin:cm3x>", {}, undefined, kinds), "Lunch? [poll]");
    assert.equal(messagePreview("Lunch? <plugin:cm3x>"), "Lunch? [plugin]");
    assert.equal(messagePreview("<plugin:zzz> hi", {}, undefined, kinds), "[plugin] hi");
  });

  it("keeps unknown kinds and malformed text as written", () => {
    assert.equal(messagePreview("see <issue:12>"), "see <issue:12>");
    assert.equal(messagePreview("<mention: u1>"), "<mention: u1>");
  });

  it("does not resolve tokens inside code", () => {
    assert.equal(messagePreview("`<mention:u1>`", { u1: "Ada" }), "<mention:u1>");
  });

  it("uses the first code line for a fenced block", () => {
    assert.equal(messagePreview("```ts\nconst a = 1;\nconst b = 2;\n```"), "const a = 1;");
  });

  it("uses the first non-empty line and truncates", () => {
    assert.equal(messagePreview("first\nsecond"), "first");
    assert.equal(messagePreview("first\n\nsecond"), "first");
    assert.equal(messagePreview("x".repeat(90)), `${"x".repeat(80)}…`);
    assert.equal(messagePreview(""), "");
  });
});
