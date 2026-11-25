/**
 * BullMQ queue name shared by `BullModule.registerQueue`, `@InjectQueue`, and
 * `@Processor`. Keep in sync with `NOTIFICATION_QUEUE_NAME` env default.
 */
export const NOTIFICATIONS_QUEUE = "notifications";

/** Default job attempts / backoff for notification delivery jobs. */
export const NOTIFICATION_JOB_ATTEMPTS = 3;
export const NOTIFICATION_JOB_BACKOFF_MS = 2000;
