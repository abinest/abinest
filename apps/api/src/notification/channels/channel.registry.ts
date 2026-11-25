import { type NotificationChannel } from "@abinest/contracts";
import { Injectable, Optional } from "@nestjs/common";

import { EmailChannel } from "./email.channel";
import { InAppChannel } from "./in-app.channel";
import { type NotificationChannelAdapter } from "./notification-channel";
import { SmsChannel } from "./sms.channel";

/** Resolves a channel name to its adapter. Unknown channels return `undefined`. */
@Injectable()
export class ChannelRegistry {
  private readonly byChannel: Map<NotificationChannel, NotificationChannelAdapter>;

  constructor(inApp: InAppChannel, sms: SmsChannel, @Optional() email?: EmailChannel) {
    const adapters: NotificationChannelAdapter[] = [inApp, sms];
    if (email) {
      adapters.push(email);
    }
    this.byChannel = new Map(adapters.map((adapter) => [adapter.channel, adapter]));
  }

  get(channel: NotificationChannel): NotificationChannelAdapter | undefined {
    return this.byChannel.get(channel);
  }
}
