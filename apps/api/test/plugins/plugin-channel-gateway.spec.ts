import { PluginChannelGateway } from "../../src/plugins/plugin-channel-gateway";

const input = { channel: "session", key: "s1", event: "vote.cast", data: {}, userId: "u1" };

const handlers = () => ({
  publish: jest.fn().mockResolvedValue(undefined),
  kick: jest.fn().mockResolvedValue(undefined),
  close: jest.fn().mockResolvedValue(undefined),
  evict: jest.fn().mockResolvedValue(undefined),
});

describe("PluginChannelGateway", () => {
  it.each(["publish", "kick", "close"] as const)(
    "forwards %s with the plugin id after configure",
    async (call) => {
      const gateway = new PluginChannelGateway();
      const configured = handlers();
      gateway.configure(configured);

      await gateway[call]("poker-plugin", input);

      expect(configured[call]).toHaveBeenCalledWith("poker-plugin", input);
    },
  );

  it.each(["publish", "kick", "close"] as const)("rejects %s before configure", async (call) => {
    await expect(new PluginChannelGateway()[call]("poker-plugin", input)).rejects.toThrow(
      /not configured/,
    );
  });

  it("forwards eviction, and ignores one before configure", async () => {
    const gateway = new PluginChannelGateway();
    await expect(gateway.evict("poker-plugin")).resolves.toBeUndefined();

    const configured = handlers();
    gateway.configure(configured);
    await gateway.evict("poker-plugin");

    expect(configured.evict).toHaveBeenCalledWith("poker-plugin");
  });
});
