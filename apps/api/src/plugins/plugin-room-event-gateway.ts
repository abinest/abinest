import { type PluginAppCtx } from "@abinest/plugin-sdk-server";
import { Injectable } from "@nestjs/common";

export type PluginRoomEventPublishInput = Parameters<PluginAppCtx["realtime"]["publish"]>[0];

type PluginRoomEventPublish = (
  pluginId: string,
  input: PluginRoomEventPublishInput,
) => Promise<void>;

/** Host-owned port: plugins publish room events without the host knowing PluginRoomEventsService. */
@Injectable()
export class PluginRoomEventGateway {
  private handler: PluginRoomEventPublish | undefined;

  configure(publish: PluginRoomEventPublish): void {
    this.handler = publish;
  }

  async publish(pluginId: string, input: PluginRoomEventPublishInput): Promise<void> {
    if (!this.handler) {
      throw new Error("plugin room events are not configured");
    }
    await this.handler(pluginId, input);
  }
}
