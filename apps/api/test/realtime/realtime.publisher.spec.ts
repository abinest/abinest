import { type PluginEmbedUpdatedEvent } from "@abinest/contracts";
import { type Server } from "socket.io";

import { RealtimePublisher } from "../../src/realtime/realtime.publisher";

describe("RealtimePublisher.emitPluginEmbedUpdated", () => {
  const event: PluginEmbedUpdatedEvent = {
    type: "plugin.embed.updated",
    roomId: "r1",
    embedId: "cm3x",
    pluginId: "poll-plugin",
    kind: "poll",
    data: { revision: 1 },
  };

  it("emits only to the room channel", () => {
    const emit = jest.fn();
    const to = jest.fn().mockReturnValue({ emit });
    const publisher = new RealtimePublisher();
    publisher.bind({ to } as unknown as Server);

    publisher.emitPluginEmbedUpdated(event);

    expect(to).toHaveBeenCalledTimes(1);
    expect(to).toHaveBeenCalledWith("room:r1");
    expect(emit).toHaveBeenCalledWith("event", event);
  });

  it("does nothing before a server is bound", () => {
    expect(() => new RealtimePublisher().emitPluginEmbedUpdated(event)).not.toThrow();
  });
});
