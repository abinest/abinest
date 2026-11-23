import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  extractInlineTokens,
  parseLeadingCommand,
  serializeInlineToken,
} from "../../src/messages/inline-token";
import { parseMessageMentions } from "../../src/messages/mention.schema";

describe("extractInlineTokens", () => {
  it("recognizes a mention token", () => {
    assert.deepEqual(extractInlineTokens("hi <mention:u1>"), [
      { kind: "mention", id: "u1", raw: "<mention:u1>" },
    ]);
  });

  it("recognizes a plugin token inside text", () => {
    assert.deepEqual(extractInlineTokens("Lunch? <plugin:cm3x>"), [
      { kind: "plugin", id: "cm3x", raw: "<plugin:cm3x>" },
    ]);
  });

  it("does not find plugin tokens in code or escaped text", () => {
    assert.deepEqual(extractInlineTokens("`<plugin:cm3x>`"), []);
    assert.deepEqual(extractInlineTokens("```\n<plugin:cm3x>\n```"), []);
    assert.deepEqual(extractInlineTokens("\\<plugin:cm3x>"), []);
    assert.deepEqual(extractInlineTokens("&lt;plugin:cm3x&gt;"), []);
  });

  it("ignores malformed text", () => {
    for (const body of ["<mention: u1>", "<Mention:u1>", "<mention:>", "<mention:u1"]) {
      assert.deepEqual(extractInlineTokens(body), [], body);
    }
  });

  it("keeps unknown kinds as tokens for the renderer", () => {
    assert.deepEqual(
      extractInlineTokens("see <issue:12>").map((t) => t.kind),
      ["issue"],
    );
  });

  it("skips inline, fenced and indented code", () => {
    assert.deepEqual(extractInlineTokens("`<mention:u2>`"), []);
    assert.deepEqual(extractInlineTokens("```\n<command:hello>\n```"), []);
    assert.deepEqual(extractInlineTokens("para\n\n    <mention:u2>\n"), []);
  });

  it("does not treat escaped forms as tokens", () => {
    assert.deepEqual(extractInlineTokens("\\<mention:u1>"), []);
    assert.deepEqual(extractInlineTokens("&lt;mention:u1&gt;"), []);
  });

  it("finds tokens inside emphasis and lists", () => {
    assert.equal(extractInlineTokens("**<mention:u1>**").length, 1);
    assert.equal(extractInlineTokens("- <mention:u1>\n- <mention:u2>").length, 2);
  });
});

describe("parseMessageMentions", () => {
  it("collapses duplicate users and flags everyone", () => {
    assert.deepEqual(parseMessageMentions("<mention:u1> <mention:u1> <mention:everyone>"), {
      userIds: ["u1"],
      hasEveryone: true,
    });
  });

  it("does not count literal @everyone or the legacy user form", () => {
    assert.deepEqual(parseMessageMentions("@everyone @<user:u1>"), {
      userIds: [],
      hasEveryone: false,
    });
  });

  it("ignores mentions in code", () => {
    assert.deepEqual(parseMessageMentions("`<mention:u1>` `<mention:everyone>`"), {
      userIds: [],
      hasEveryone: false,
    });
  });
});

describe("parseLeadingCommand", () => {
  it("reads the leading token with args", () => {
    assert.deepEqual(parseLeadingCommand("<command:hello> there <mention:u2>"), {
      name: "hello",
      args: "there <mention:u2>",
    });
  });

  it("returns empty args when nothing follows", () => {
    assert.deepEqual(parseLeadingCommand("<command:hello>"), { name: "hello", args: "" });
    assert.deepEqual(parseLeadingCommand("  <command:hello>  "), { name: "hello", args: "" });
  });

  it("only the first token is the command", () => {
    assert.deepEqual(parseLeadingCommand("<command:hello> then <command:roll>"), {
      name: "hello",
      args: "then <command:roll>",
    });
  });

  it("keeps later blocks in the args", () => {
    assert.equal(parseLeadingCommand("<command:hello> a\n\nb")?.args, "a\n\nb");
  });

  it("ignores mid-body, plain slash, code and non-command kinds", () => {
    assert.equal(parseLeadingCommand("try <command:hello>"), undefined);
    assert.equal(parseLeadingCommand("/hello there"), undefined);
    assert.equal(parseLeadingCommand("```\n<command:hello>\n```"), undefined);
    assert.equal(parseLeadingCommand("    <command:hello>"), undefined);
    assert.equal(parseLeadingCommand("<mention:u1> <command:hello>"), undefined);
    assert.equal(parseLeadingCommand("\\<command:hello>"), undefined);
    assert.equal(parseLeadingCommand(""), undefined);
  });
});

describe("serializeInlineToken", () => {
  it("builds a token and rejects invalid ids", () => {
    assert.equal(serializeInlineToken("mention", "u1"), "<mention:u1>");
    assert.equal(serializeInlineToken("plugin", "cm3x"), "<plugin:cm3x>");
    assert.throws(() => serializeInlineToken("mention", "a b"));
    assert.throws(() => serializeInlineToken("mention", ""));
  });
});
