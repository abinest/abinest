import { decodeSearchCursor, encodeSearchCursor } from "./search-cursor";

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
  });
});
