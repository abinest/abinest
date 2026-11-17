import { PluginMessageGateway } from "../../src/plugins/plugin-message-gateway";

describe("PluginMessageGateway", () => {
  it("forwards pluginId after configure", () => {
    const gateway = new PluginMessageGateway();
    const send = jest.fn();
    gateway.configure(send);
    gateway.sendMessage("hello", { roomId: "room-1", body: "selam" });
    expect(send).toHaveBeenCalledWith("hello", { roomId: "room-1", body: "selam" });
  });

  it("throws before configure", () => {
    const gateway = new PluginMessageGateway();
    expect(() => gateway.sendMessage("hello", { roomId: "room-1", body: "selam" })).toThrow(
      /not configured/,
    );
  });
});
