import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { MarkdownManager } from "@tiptap/markdown";
import StarterKit from "@tiptap/starter-kit";

// Pins the TipTap behaviour the `message-inline-tokens` requirement "Escaped text is not a
// token" depends on: typed `<` is entity-encoded outside code, so it never forms a token.
const manager = new MarkdownManager({
  extensions: [StarterKit.configure({ link: false, codeBlock: {} })],
});

function paragraph(text: string, marks?: { type: string }[]) {
  return {
    type: "doc",
    content: [
      { type: "paragraph", content: [{ type: "text", text, ...(marks ? { marks } : {}) }] },
    ],
  };
}

describe("typed token text", () => {
  it("is not serialized as a raw token outside code", () => {
    const markdown = manager.serialize(paragraph("<mention:u1> <command:hello>"));
    assert.ok(!markdown.includes("<mention:"), markdown);
    assert.ok(!markdown.includes("<command:"), markdown);
  });

  it("stays raw inside a code mark, where the tokenizer ignores it", () => {
    const markdown = manager.serialize(paragraph("<mention:u1>", [{ type: "code" }]));
    assert.equal(markdown, "`<mention:u1>`");
  });
});
