import { PluginChannelRegistry } from "../../src/plugins/plugin-channel-registry";

describe("PluginChannelRegistry", () => {
  let registry: PluginChannelRegistry;

  beforeEach(() => {
    registry = new PluginChannelRegistry();
  });

  it("returns a registered channel with its authorize", () => {
    const authorize = () => true;
    const cards = { name: "cards", scope: "room" as const, roomKinds: ["CHAT" as const] };
    const session = { name: "session", authorize };

    registry.register("poll-plugin", cards);
    registry.register("poll-plugin", session);

    expect(registry.get("poll-plugin", "cards")).toEqual(cards);
    expect(registry.get("poll-plugin", "session")?.authorize).toBe(authorize);
    expect(registry.get("poll-plugin", "nope")).toBeUndefined();
    expect(registry.get("ghost", "cards")).toBeUndefined();
  });

  it("rejects the same name twice in one plugin and keeps the first", () => {
    registry.register("poll-plugin", { name: "cards", scope: "room" });

    expect(() => {
      registry.register("poll-plugin", { name: "cards", authorize: () => true });
    }).toThrow("Duplicate plugin channel cards");
    expect(registry.get("poll-plugin", "cards")?.scope).toBe("room");
  });

  it("lets two plugins share a name", () => {
    registry.register("poll-plugin", { name: "cards", scope: "room" });
    registry.register("vote-plugin", { name: "cards", authorize: () => true });

    expect(registry.get("poll-plugin", "cards")?.scope).toBe("room");
    expect(registry.get("vote-plugin", "cards")?.scope).toBeUndefined();
  });

  it.each([
    [
      "roomKinds without a scope",
      { name: "session", roomKinds: ["PLUGIN" as const], authorize: () => true },
      "roomKinds requires a scope",
    ],
    [
      "empty roomKinds",
      { name: "cards", scope: "room" as const, roomKinds: [] },
      "non-empty list of distinct room kinds",
    ],
    [
      "repeated roomKinds",
      { name: "cards", scope: "room" as const, roomKinds: ["CHAT" as const, "CHAT" as const] },
      "non-empty list of distinct room kinds",
    ],
    ["an unscoped channel without authorize", { name: "session" }, "requires authorize"],
  ])("rejects %s", (_name, channel, message) => {
    expect(() => {
      registry.register("poll-plugin", channel);
    }).toThrow(message);
    expect(registry.get("poll-plugin", channel.name)).toBeUndefined();
  });

  it("clears only one plugin", () => {
    registry.register("poll-plugin", { name: "cards", scope: "room" });
    registry.register("vote-plugin", { name: "cards", scope: "room" });

    registry.clear("poll-plugin");

    expect(registry.get("poll-plugin", "cards")).toBeUndefined();
    expect(registry.get("vote-plugin", "cards")).toBeDefined();
  });
});
