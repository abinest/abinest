import { PluginEventDispatcher } from "./plugin-event-dispatcher";

async function flushAsync(): Promise<void> {
  await new Promise<void>((resolve) => {
    setImmediate(resolve);
  });
}

describe("PluginEventDispatcher", () => {
  it("delivers a payload to subscribers of that event", async () => {
    const events = new PluginEventDispatcher();
    const hello = jest.fn();
    const other = jest.fn();
    events.on("message.command", hello);
    events.on("other.event", other);
    events.emit("message.command", { roomId: "room-1" });
    await flushAsync();
    expect(hello).toHaveBeenCalledWith({ roomId: "room-1" });
    expect(other).not.toHaveBeenCalled();
  });

  it("does not throw to the caller when a handler rejects", async () => {
    const events = new PluginEventDispatcher();
    events.on("message.command", () => {
      throw new Error("handle boom");
    });
    expect(() => events.emit("message.command", {})).not.toThrow();
    await flushAsync();
  });
});
