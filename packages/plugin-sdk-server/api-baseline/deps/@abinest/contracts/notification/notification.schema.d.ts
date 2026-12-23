import { z } from "zod";
/**
 * Notification contracts shared between the API and clients.
 *
 * Zod-first: job payloads, notify inputs and in-app list shapes live here so
 * workers and HTTP handlers validate against the same schemas.
 */
export declare const notificationChannelSchema: z.ZodEnum<{
    email: "email";
    in_app: "in_app";
    sms: "sms";
}>;
export type NotificationChannel = z.infer<typeof notificationChannelSchema>;
/** Value accessor, e.g. `NotificationChannel.in_app`. */
export declare const NotificationChannel: {
    email: "email";
    in_app: "in_app";
    sms: "sms";
};
export declare const notifyInputSchema: z.ZodObject<{
    userId: z.ZodString;
    type: z.ZodString;
    title: z.ZodString;
    body: z.ZodString;
    data: z.ZodOptional<z.ZodRecord<z.ZodString, z.ZodUnknown>>;
}, z.core.$strip>;
export type NotifyInput = z.infer<typeof notifyInputSchema>;
export declare const notificationJobSchema: z.ZodObject<{
    notificationId: z.ZodString;
    deliveryId: z.ZodString;
    channel: z.ZodEnum<{
        email: "email";
        in_app: "in_app";
        sms: "sms";
    }>;
}, z.core.$strip>;
export type NotificationJob = z.infer<typeof notificationJobSchema>;
export declare const notificationSchema: z.ZodObject<{
    id: z.ZodString;
    userId: z.ZodString;
    type: z.ZodString;
    title: z.ZodString;
    body: z.ZodString;
    data: z.ZodNullable<z.ZodRecord<z.ZodString, z.ZodUnknown>>;
    readAt: z.ZodNullable<z.ZodString>;
    createdAt: z.ZodString;
}, z.core.$strip>;
export type Notification = z.infer<typeof notificationSchema>;
export declare const NOTIFICATION_SORTABLE_FIELDS: readonly ["createdAt"];
export type NotificationSortField = (typeof NOTIFICATION_SORTABLE_FIELDS)[number];
export declare const notificationListFilterSchema: z.ZodObject<{
    unread: z.ZodPipe<z.ZodOptional<z.ZodEnum<{
        true: "true";
        false: "false";
    }>>, z.ZodTransform<boolean | undefined, "true" | "false" | undefined>>;
    type: z.ZodOptional<z.ZodString>;
    excludeType: z.ZodOptional<z.ZodString>;
}, z.core.$strip>;
export type NotificationListFilter = z.infer<typeof notificationListFilterSchema>;
export declare const notificationListQuerySchema: z.ZodObject<{
    limit: z.ZodDefault<z.ZodCoercedNumber<unknown>>;
    cursor: z.ZodOptional<z.ZodString>;
    sort: z.ZodPipe<z.ZodOptional<z.ZodString>, z.ZodTransform<import("../pagination/pagination.schema").SortItem<"createdAt">[], string | undefined>>;
    filter: z.ZodOptional<z.ZodRecord<z.ZodString, z.ZodString>> | z.ZodOptional<z.ZodObject<{
        unread: z.ZodPipe<z.ZodOptional<z.ZodEnum<{
            true: "true";
            false: "false";
        }>>, z.ZodTransform<boolean | undefined, "true" | "false" | undefined>>;
        type: z.ZodOptional<z.ZodString>;
        excludeType: z.ZodOptional<z.ZodString>;
    }, z.core.$strip>>;
}, z.core.$strip>;
export type NotificationListQuery = z.infer<typeof notificationListQuerySchema>;
export declare const notificationListPageSchema: z.ZodObject<{
    data: z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        userId: z.ZodString;
        type: z.ZodString;
        title: z.ZodString;
        body: z.ZodString;
        data: z.ZodNullable<z.ZodRecord<z.ZodString, z.ZodUnknown>>;
        readAt: z.ZodNullable<z.ZodString>;
        createdAt: z.ZodString;
    }, z.core.$strip>>;
    nextCursor: z.ZodNullable<z.ZodString>;
    hasMore: z.ZodBoolean;
}, z.core.$strip>;
export type NotificationListPage = z.infer<typeof notificationListPageSchema>;
