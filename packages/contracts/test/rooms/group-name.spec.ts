import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { derivedGroupName } from "../../src/rooms/group-name";

function person(id: string, name: string | null, email = `${id}@example.com`) {
  return { id, email, name };
}

const ada = person("a", "Ada");
const bora = person("b", "Bora");
const cem = person("c", "Cem");
const deniz = person("d", "Deniz");

describe("derivedGroupName", () => {
  it("lists the others in roster order", () => {
    assert.equal(derivedGroupName([deniz, cem, ada, bora], "a"), "Bora, Cem, Deniz");
  });

  it("counts people beyond the first three", () => {
    const people = [ada, bora, cem, deniz, person("e", "Ece"), person("f", "Fikret")];
    assert.equal(derivedGroupName(people, "a"), "Bora, Cem, Deniz +2");
  });

  it("orders null names last and falls back to the email", () => {
    const people = [person("y", null, "y@example.com"), ada, person("x", "  ", "x@example.com")];
    assert.equal(derivedGroupName(people, "a"), "x@example.com, y@example.com");
  });

  it("works when the caller is not in the list", () => {
    assert.equal(derivedGroupName([cem, bora], "a"), "Bora, Cem");
  });

  it("falls back to the caller when alone", () => {
    assert.equal(derivedGroupName([ada], "a"), "Ada");
  });
});
