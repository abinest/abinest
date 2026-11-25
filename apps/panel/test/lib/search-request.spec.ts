import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { globalSearchResponseSchema } from "@abinest/contracts";

import { searchRequestParams } from "../../src/lib/search-request.ts";

describe("search request", () => {
  it("sends filesLimit as the string 0 and keeps the files cursor", () => {
    const params = searchRequestParams({
      q: "pdf",
      peopleLimit: 0,
      roomsLimit: 0,
      messagesLimit: 0,
      filesLimit: 0,
      filesCursor: "cursor-1",
    });
    assert.equal(params.filesLimit, "0");
    assert.equal(params.peopleLimit, "0");
    assert.equal(params.filesCursor, "cursor-1");
  });

  it("still parses a four-group response and rejects a three-group payload", () => {
    const page = { items: [], nextCursor: null };
    const four = { people: page, rooms: page, messages: page, files: page };
    assert.equal(globalSearchResponseSchema.safeParse(four).success, true);
    const { files: _files, ...three } = four;
    assert.equal(globalSearchResponseSchema.safeParse(three).success, false);
  });
});
