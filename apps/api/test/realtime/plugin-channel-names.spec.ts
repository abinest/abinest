import {
  parsePluginChannelName,
  pluginChannelName,
  pluginIndexName,
} from "../../src/realtime/plugin-channel-names";

const base = { pluginId: "poker-plugin", channel: "session" };

describe("plugin channel names", () => {
  it.each([
    [{ ...base, roomId: "r1", key: "s1" }, "plugin:poker-plugin:session:r1:s1"],
    [{ ...base, roomId: "r1", key: null }, "plugin:poker-plugin:session:r1:"],
    [{ ...base, roomId: null, key: "s1" }, "plugin:poker-plugin:session::s1"],
  ])("round-trips %j", (address, name) => {
    expect(pluginChannelName(address)).toBe(name);
    expect(parsePluginChannelName(name)).toEqual(address);
  });

  it("names the index of a plugin", () => {
    expect(pluginIndexName("poker-plugin")).toBe("plugin-index:poker-plugin");
  });

  it.each([
    "room:r1",
    "user:u1",
    "presence:u1",
    pluginIndexName("poker-plugin"),
    "a1B2c3socketid",
    "plugin:poker-plugin:session:r1",
    "plugin:poker-plugin:session:r1:s1:extra",
    "plugin::session:r1:s1",
    "plugin:poker-plugin::r1:s1",
  ])("rejects the foreign name %s", (name) => {
    expect(parsePluginChannelName(name)).toBeNull();
  });
});
