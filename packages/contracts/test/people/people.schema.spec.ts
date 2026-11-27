import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  peopleSearchQuerySchema,
  peopleSearchResponseSchema,
} from "../../src/people/people.schema";

const person = { id: "u2", email: "bora@example.com", name: "Bora", avatarUpdatedAt: null };

describe("peopleSearchQuerySchema", () => {
  it("trims the value", () => {
    assert.deepEqual(peopleSearchQuerySchema.parse({ search: "  ada " }), { search: "ada" });
  });

  it("rejects fewer than two characters after trim", () => {
    assert.equal(peopleSearchQuerySchema.safeParse({ search: " a " }).success, false);
  });

  it("rejects more than 120 characters", () => {
    assert.equal(peopleSearchQuerySchema.safeParse({ search: "a".repeat(121) }).success, false);
  });
});

describe("peopleSearchResponseSchema", () => {
  it("accepts public fields", () => {
    assert.equal(peopleSearchResponseSchema.safeParse({ data: [person] }).success, true);
  });

  it("rejects room context or a role on a person", () => {
    assert.equal(
      peopleSearchResponseSchema.safeParse({ data: [{ ...person, room: null }] }).success,
      false,
    );
    assert.equal(
      peopleSearchResponseSchema.safeParse({ data: [{ ...person, role: "ADMIN" }] }).success,
      false,
    );
  });
});
