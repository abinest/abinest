import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { parseQuery } from "vue-router";

import { assertRoomQuery, isSameRoomQuery, parseRoomQuery } from "../../src/lib/room-query.ts";

const parse = (search: string) => parseRoomQuery(parseQuery(search));

const numbered = (count: number) =>
  Object.fromEntries(Array.from({ length: count }, (_, index) => [`a${index + 1}`, "x"]));

describe("parseRoomQuery", () => {
  it("drops invalid keys without touching the input", () => {
    const input = { Issue: "1", issue_id: "2", issue: "3" };
    assert.deepEqual(parseRoomQuery(input), { issue: "3" });
    assert.deepEqual(input, { Issue: "1", issue_id: "2", issue: "3" });
  });

  it("takes the first value of a repeated key", () => {
    assert.deepEqual(parse("tag=a&tag=b"), { tag: "a" });
  });

  it("drops a key without a value and keeps an empty one", () => {
    assert.deepEqual(parse("open&issue=42&filter="), { issue: "42", filter: "" });
  });

  it("reads a key that names an object member", () => {
    assert.deepEqual(parse("constructor=1"), { constructor: "1" });
  });

  it("drops a value longer than 256 characters", () => {
    assert.deepEqual(parse(`note=${"x".repeat(257)}`), {});
    assert.deepEqual(parse(`note=${"x".repeat(256)}`), { note: "x".repeat(256) });
  });

  it("keeps the first 8 keys in URL order", () => {
    const search = Object.keys(numbered(10))
      .map((key) => `${key}=x`)
      .join("&");
    assert.deepEqual(Object.keys(parse(search)), Object.keys(numbered(8)));
  });

  it("freezes the result", () => {
    assert.equal(Object.isFrozen(parse("issue=42")), true);
  });
});

describe("isSameRoomQuery", () => {
  it("compares keys and values, not order", () => {
    assert.equal(isSameRoomQuery({ a: "1", b: "2" }, { b: "2", a: "1" }), true);
    assert.equal(isSameRoomQuery({ a: "1" }, { a: "2" }), false);
    assert.equal(isSameRoomQuery({ a: "1" }, { a: "1", b: "2" }), false);
    assert.equal(isSameRoomQuery({ a: "1" }, { b: "1" }), false);
  });
});

describe("assertRoomQuery", () => {
  it("accepts a query within the limits", () => {
    assert.doesNotThrow(() => assertRoomQuery({ ...numbered(7), issue: "x".repeat(256) }));
  });

  it("throws on an invalid key", () => {
    assert.throws(() => assertRoomQuery({ Issue: "42" }), /invalid room query key "Issue"/);
  });

  it("throws on a value that is not a string", () => {
    assert.throws(() => assertRoomQuery({ issue: 42 }), /value of "issue"/);
  });

  it("throws on a value that is too long", () => {
    assert.throws(() => assertRoomQuery({ note: "x".repeat(257) }), /value of "note"/);
  });

  it("throws on more than 8 keys", () => {
    assert.throws(() => assertRoomQuery(numbered(9)), /at most 8 keys/);
  });
});
