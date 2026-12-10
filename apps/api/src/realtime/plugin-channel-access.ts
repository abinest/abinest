import { type PluginChannelAck, type PluginChannelSubscribeInput } from "@abinest/contracts";
import { Injectable } from "@nestjs/common";

type PluginChannelDecide = (
  rawToken: string,
  input: PluginChannelSubscribeInput,
) => Promise<PluginChannelAck>;

/** Realtime-owned port: the gateway asks who may subscribe without knowing about plugins. */
@Injectable()
export class PluginChannelAccess {
  private handler: PluginChannelDecide | undefined;

  configure(decide: PluginChannelDecide): void {
    this.handler = decide;
  }

  async decide(rawToken: string, input: PluginChannelSubscribeInput): Promise<PluginChannelAck> {
    return this.handler ? this.handler(rawToken, input) : { ok: false, reason: "unavailable" };
  }
}
