import { decodeSearchCursor, encodeSearchCursor } from "../../src/search/search-cursor";

describe("search-cursor", () => {
  const secret = "test-search-cursor-secret";

  it("round-trips a people cursor", () => {
    const encoded = encodeSearchCursor(secret, {
      kind: "people",
      score: 0.42,
      id: "user-1",
      q: "ada",
    });
    expect(decodeSearchCursor(secret, encoded, "people", "ada")).toEqual({
      kind: "people",
      score: 0.42,
      id: "user-1",
      q: "ada",
    });
  });

  it("round-trips a files cursor", () => {
    const encoded = encodeSearchCursor(secret, {
      kind: "files",
      score: 0.33,
      id: "file-1",
      q: "notes",
    });
    expect(decodeSearchCursor(secret, encoded, "files", "notes")).toEqual({
      kind: "files",
      score: 0.33,
      id: "file-1",
      q: "notes",
    });
  });

  it("round-trips a rooms cursor", () => {
    const encoded = encodeSearchCursor(secret, {
      kind: "rooms",
      score: 0.55,
      id: "room-1",
      q: "general",
    });
    expect(decodeSearchCursor(secret, encoded, "rooms", "general")).toEqual({
      kind: "rooms",
      score: 0.55,
      id: "room-1",
      q: "general",
    });
  });

  it("rejects tampered signatures", () => {
    const encoded = encodeSearchCursor(secret, {
      kind: "people",
      score: 0.5,
      id: "user-1",
      q: "ada",
    });
    const [payload] = encoded.split(".");
    expect(decodeSearchCursor(secret, `${payload}.bogus`, "people", "ada")).toBeNull();
  });

  it("rejects cursors for a different query or kind", () => {
    const encoded = encodeSearchCursor(secret, {
      kind: "people",
      score: 0.5,
      id: "user-1",
      q: "ada",
    });
    expect(decodeSearchCursor(secret, encoded, "people", "bob")).toBeNull();
    expect(decodeSearchCursor(secret, encoded, "messages", "ada")).toBeNull();
    expect(decodeSearchCursor(secret, encoded, "rooms", "ada")).toBeNull();
    expect(decodeSearchCursor(secret, encoded, "files", "ada")).toBeNull();
  });

  it("rejects a files cursor checked as another kind", () => {
    const encoded = encodeSearchCursor(secret, {
      kind: "files",
      score: 0.33,
      id: "file-1",
      q: "notes",
    });
    expect(decodeSearchCursor(secret, encoded, "rooms", "notes")).toBeNull();
    expect(decodeSearchCursor(secret, encoded, "files", "other")).toBeNull();
  });
});
