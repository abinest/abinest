import { type PluginAppCtx } from "@abinest/plugin-sdk-server";
import { Injectable } from "@nestjs/common";

type Realtime = PluginAppCtx["realtime"];
export type PluginChannelPublishInput = Parameters<Realtime["publish"]>[0];
export type PluginChannelKickInput = Parameters<Realtime["kick"]>[0];
export type PluginChannelCloseInput = Parameters<Realtime["close"]>[0];

interface PluginChannelHandlers {
  publish(pluginId: string, input: PluginChannelPublishInput): Promise<void>;
  kick(pluginId: string, input: PluginChannelKickInput): Promise<void>;
  close(pluginId: string, input: PluginChannelCloseInput): Promise<void>;
  evict(pluginId: string): Promise<void>;
}

/** Host-owned port: plugins drive their channels without the host knowing PluginChannelsService. */
@Injectable()
export class PluginChannelGateway {
  private handlers: PluginChannelHandlers | undefined;

  configure(handlers: PluginChannelHandlers): void {
    this.handlers = handlers;
  }

  async publish(pluginId: string, input: PluginChannelPublishInput): Promise<void> {
    await this.requireHandlers().publish(pluginId, input);
  }

  async kick(pluginId: string, input: PluginChannelKickInput): Promise<void> {
    await this.requireHandlers().kick(pluginId, input);
  }

  async close(pluginId: string, input: PluginChannelCloseInput): Promise<void> {
    await this.requireHandlers().close(pluginId, input);
  }

  /** A no-op before configure: nobody can have subscribed yet, and a worker exit must not throw. */
  async evict(pluginId: string): Promise<void> {
    await this.handlers?.evict(pluginId);
  }

  private requireHandlers(): PluginChannelHandlers {
    if (!this.handlers) {
      throw new Error("plugin channels are not configured");
    }
    return this.handlers;
  }
}
