import { NotificationChannel } from "@abinest/contracts";
import { Injectable } from "@nestjs/common";

import {
  type NotificationChannelAdapter,
  type NotificationSendContext,
} from "./notification-channel";

/**
 * In-app channel: the notification row is already persisted by `notify()`.
 * Delivery status is updated by the processor after a successful `send()`.
 */
@Injectable()
export class InAppChannel implements NotificationChannelAdapter {
  readonly channel = NotificationChannel.in_app;

  isEnabled(): boolean {
    return true;
  }

  send(_ctx: NotificationSendContext): Promise<void> {
    // Persistence already happened in NotificationService.notify().
    return Promise.resolve();
  }
}
