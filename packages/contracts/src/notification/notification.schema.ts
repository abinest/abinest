import { z } from "zod";

import { createCursorPageSchema, createCursorQuerySchema } from "../pagination/pagination.schema";

/**
 * Notification contracts shared between the API and clients.
 *
 * Zod-first: job payloads, notify inputs and in-app list shapes live here so
 * workers and HTTP handlers validate against the same schemas.
 */

// --- Channels ---

export const notificationChannelSchema = z.enum(["in_app", "email", "sms"]);

export type NotificationChannel = z.infer<typeof notificationChannelSchema>;

/** Value accessor, e.g. `NotificationChannel.in_app`. */
export const NotificationChannel = notificationChannelSchema.enum;

// --- Notify (internal / service input) ---

// Callers never choose channels: delivery is derived from the mail and notification settings.

export const notifyInputSchema = z.object({
  userId: z.string().min(1),
  /** Stable event key, e.g. `auth.welcome` or `billing.invoice_ready`. */
  type: z.string().min(1).max(120),
  title: z.string().min(1).max(200),
  body: z.string().min(1).max(2000),
  data: z.record(z.string(), z.unknown()).optional(),
});

export type NotifyInput = z.infer<typeof notifyInputSchema>;

// --- Job payload (BullMQ) ---

export const notificationJobSchema = z.object({
  notificationId: z.string().min(1),
  deliveryId: z.string().min(1),
  channel: notificationChannelSchema,
});

export type NotificationJob = z.infer<typeof notificationJobSchema>;

// --- In-app notification (API response) ---

export const notificationSchema = z.object({
  id: z.string(),
  userId: z.string(),
  type: z.string(),
  title: z.string(),
  body: z.string(),
  data: z.record(z.string(), z.unknown()).nullable(),
  readAt: z.string().datetime().nullable(),
  createdAt: z.string().datetime(),
});

export type Notification = z.infer<typeof notificationSchema>;

export const NOTIFICATION_SORTABLE_FIELDS = ["createdAt"] as const;

export type NotificationSortField = (typeof NOTIFICATION_SORTABLE_FIELDS)[number];

const notificationTypeFilterSchema = z.string().min(1).max(120);

export const notificationListFilterSchema = z
  .object({
    /**
     * `true` returns only rows whose `readAt` is empty.
     * `false` returns only rows whose `readAt` is set.
     * Omit the field to return both.
     */
    unread: z
      .enum(["true", "false"])
      .optional()
      .transform((value) => (value === undefined ? undefined : value === "true")),
    /** Exact `Notification.type`. Mutually exclusive with `excludeType`. */
    type: notificationTypeFilterSchema.optional(),
    /** Every type except this value. Mutually exclusive with `type`. */
    excludeType: notificationTypeFilterSchema.optional(),
  })
  .superRefine((value, ctx) => {
    if (value.type !== undefined && value.excludeType !== undefined) {
      ctx.addIssue({
        code: "custom",
        message: "Set only one of filter[type] and filter[excludeType].",
        path: ["excludeType"],
      });
    }
  });

export type NotificationListFilter = z.infer<typeof notificationListFilterSchema>;

export const notificationListQuerySchema = createCursorQuerySchema({
  sortableFields: NOTIFICATION_SORTABLE_FIELDS,
  filter: notificationListFilterSchema,
});

export type NotificationListQuery = z.infer<typeof notificationListQuerySchema>;

export const notificationListPageSchema = createCursorPageSchema(notificationSchema);

export type NotificationListPage = z.infer<typeof notificationListPageSchema>;
