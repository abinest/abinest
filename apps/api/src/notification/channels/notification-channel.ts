import { type NotificationChannel as ChannelName } from "@abinest/contracts";

/** Context passed to every channel adapter when delivering a notification. */
export interface NotificationSendContext {
  notificationId: string;
  deliveryId: string;
  userId: string;
  type: string;
  title: string;
  body: string;
  data: Record<string, unknown> | null;
}

/**
 * Swappable delivery backend for a single channel (in-app, email, sms, ...).
 * Register implementations in `ChannelRegistry`; the processor never imports
 * concrete classes.
 */
export interface NotificationChannelAdapter {
  readonly channel: ChannelName;

  /** Whether this channel should process jobs (config / feature flags). */
  isEnabled(): boolean;

  /** Deliver the notification on this channel. Throw to mark delivery FAILED + retry. */
  send(ctx: NotificationSendContext): Promise<void>;
}
