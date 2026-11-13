import { Injectable } from "@nestjs/common";

export interface PluginMessageSendInput {
  roomId: string;
  body: string;
}

type PluginMessageSend = (pluginId: string, input: PluginMessageSendInput) => unknown;

/** Host-owned event port: plugins send chat bodies without the host knowing MessagesService. */
@Injectable()
export class PluginMessageGateway {
  private send: PluginMessageSend | undefined;

  configure(send: PluginMessageSend): void {
    this.send = send;
  }

  sendMessage(pluginId: string, input: PluginMessageSendInput): unknown {
    if (!this.send) {
      throw new Error("plugin message send is not configured");
    }
    return this.send(pluginId, input);
  }
}
