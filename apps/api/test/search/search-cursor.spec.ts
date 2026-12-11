import { deriveSecretKey } from "../../src/config/derive-key";
import { decodeSearchCursor, encodeSearchCursor } from "../../src/search/search-cursor";

describe("search-cursor", () => {
  const key = deriveSecretKey("test-search-cursor-secret", "search-cursor");

  it("round-trips a people cursor", () => {
    const encoded = encodeSearchCursor(key, {
      kind: "people",
      score: 0.42,
      id: "user-1",
      q: "ada",
    });
    expect(decodeSearchCursor(key, encoded, "people", "ada")).toEqual({
      kind: "people",
      score: 0.42,
      id: "user-1",
      q: "ada",
    });
  });

  it("round-trips a files cursor", () => {
    const encoded = encodeSearchCursor(key, {
      kind: "files",
      score: 0.33,
      id: "file-1",
      q: "notes",
    });
    expect(decodeSearchCursor(key, encoded, "files", "notes")).toEqual({
      kind: "files",
      score: 0.33,
      id: "file-1",
      q: "notes",
    });
  });

  it("round-trips a rooms cursor", () => {
    const encoded = encodeSearchCursor(key, {
      kind: "rooms",
      score: 0.55,
      id: "room-1",
      q: "general",
    });
    expect(decodeSearchCursor(key, encoded, "rooms", "general")).toEqual({
      kind: "rooms",
      score: 0.55,
      id: "room-1",
      q: "general",
    });
  });

  it("rejects tampered signatures", () => {
    const encoded = encodeSearchCursor(key, {
      kind: "people",
      score: 0.5,
      id: "user-1",
      q: "ada",
    });
    const [payload] = encoded.split(".");
    expect(decodeSearchCursor(key, `${payload}.bogus`, "people", "ada")).toBeNull();
  });

  it("rejects cursors for a different query or kind", () => {
    const encoded = encodeSearchCursor(key, {
      kind: "people",
      score: 0.5,
      id: "user-1",
      q: "ada",
    });
    expect(decodeSearchCursor(key, encoded, "people", "bob")).toBeNull();
    expect(decodeSearchCursor(key, encoded, "messages", "ada")).toBeNull();
    expect(decodeSearchCursor(key, encoded, "rooms", "ada")).toBeNull();
    expect(decodeSearchCursor(key, encoded, "files", "ada")).toBeNull();
  });

  it("rejects a files cursor checked as another kind", () => {
    const encoded = encodeSearchCursor(key, {
      kind: "files",
      score: 0.33,
      id: "file-1",
      q: "notes",
    });
    expect(decodeSearchCursor(key, encoded, "rooms", "notes")).toBeNull();
    expect(decodeSearchCursor(key, encoded, "files", "other")).toBeNull();
  });
});
