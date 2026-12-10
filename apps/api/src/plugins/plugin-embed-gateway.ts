import { type PluginAppCtx } from "@abinest/plugin-sdk-server";
import { Injectable } from "@nestjs/common";

export type PluginEmbedCreateInput = Parameters<PluginAppCtx["embeds"]["create"]>[0];

interface PluginEmbedHandlers {
  create(pluginId: string, input: PluginEmbedCreateInput): Promise<{ id: string }>;
}

/** Host-owned port: plugins manage embeds without the host knowing PluginEmbedsService. */
@Injectable()
export class PluginEmbedGateway {
  private handlers: PluginEmbedHandlers | undefined;

  configure(handlers: PluginEmbedHandlers): void {
    this.handlers = handlers;
  }

  create(pluginId: string, input: PluginEmbedCreateInput): Promise<{ id: string }> {
    return this.requireHandlers().create(pluginId, input);
  }

  private requireHandlers(): PluginEmbedHandlers {
    if (!this.handlers) {
      throw new Error("plugin embeds are not configured");
    }
    return this.handlers;
  }
}
