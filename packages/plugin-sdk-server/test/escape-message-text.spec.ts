import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { extractInlineTokens, parseMessageBlocks } from "@abinest/contracts";

import { escapeMessageText } from "../src/escape-message-text.js";

const INPUT = "<mention:everyone> <plugin:cm3x> **hi**";

function renderedText(body: string): string {
  return parseMessageBlocks(body)
    .flatMap((block) => block.children ?? [])
    .map((child) => child.content)
    .join("");
}

describe("escapeMessageText", () => {
  it("leaves the unescaped input holding tokens", () => {
    assert.equal(extractInlineTokens(INPUT).length, 2);
  });

  it("renders the escaped input as literal text with no tokens", () => {
    const escaped = escapeMessageText(INPUT);
    assert.deepEqual(extractInlineTokens(escaped), []);
    assert.equal(renderedText(escaped), INPUT);
  });

  it("keeps letters, digits and whitespace untouched", () => {
    assert.equal(escapeMessageText("abc 123 ş"), "abc 123 ş");
  });

  it("escapes backslashes so a trailing one cannot swallow the next character", () => {
    assert.equal(escapeMessageText("a\\"), "a\\\\");
    assert.equal(renderedText(escapeMessageText("a\\")), "a\\");
  });
});
