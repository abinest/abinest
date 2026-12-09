import { PluginRoomEventGateway } from "../../src/plugins/plugin-room-event-gateway";

const input = { roomId: "r5", event: "card.moved", data: { cardId: "c1" } };

describe("PluginRoomEventGateway", () => {
  it("forwards the plugin id and input after configure", async () => {
    const gateway = new PluginRoomEventGateway();
    const publish = jest.fn().mockResolvedValue(undefined);
    gateway.configure(publish);

    await gateway.publish("board-plugin", input);

    expect(publish).toHaveBeenCalledWith("board-plugin", input);
  });

  it("rejects before configure", async () => {
    const gateway = new PluginRoomEventGateway();

    await expect(gateway.publish("board-plugin", input)).rejects.toThrow(/not configured/);
  });

  it("rejects when the configured handler rejects", async () => {
    const gateway = new PluginRoomEventGateway();
    gateway.configure(() => Promise.reject(new Error("room not found")));

    await expect(gateway.publish("board-plugin", input)).rejects.toThrow("room not found");
  });
});
