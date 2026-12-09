import { z } from "zod";

import { callViewSchema } from "../calls/calls.schema";
import { embedDataSchema, messageSchema } from "../messages/message.schema";
import {
  presenceSelfUpdatedEventSchema,
  presenceUpdatedEventSchema,
} from "../presence/presence.schema";

export {
  presenceSelfUpdatedEventSchema,
  presenceUpdatedEventSchema,
  type PresenceSelfUpdatedEvent,
  type PresenceUpdatedEvent,
} from "../presence/presence.schema";

export const roomSubscribeSchema = z
  .object({
    roomId: z.string().min(1),
  })
  .strict();

export type RoomSubscribeInput = z.infer<typeof roomSubscribeSchema>;

export const roomUnsubscribeSchema = roomSubscribeSchema;

export type RoomUnsubscribeInput = z.infer<typeof roomUnsubscribeSchema>;

export const roomSubscribeAckSchema = z
  .object({
    roomId: z.string().min(1),
    ok: z.literal(true),
  })
  .strict();

export type RoomSubscribeAck = z.infer<typeof roomSubscribeAckSchema>;

export const roomSubscribeErrorSchema = z
  .object({
    roomId: z.string().min(1),
    code: z.literal("ROOM_NOT_FOUND"),
  })
  .strict();

export type RoomSubscribeError = z.infer<typeof roomSubscribeErrorSchema>;

export const messageCreatedEventSchema = z.object({
  type: z.literal("message.created"),
  roomId: z.string(),
  message: messageSchema,
  threadId: z.string().nullable(),
  threadLastActivityAt: z.string().datetime().nullable(),
});

export type MessageCreatedEvent = z.infer<typeof messageCreatedEventSchema>;

export const messageUpdatedEventSchema = z.object({
  type: z.literal("message.updated"),
  roomId: z.string(),
  message: messageSchema,
});

export type MessageUpdatedEvent = z.infer<typeof messageUpdatedEventSchema>;

export const pluginEmbedUpdatedEventSchema = z.object({
  type: z.literal("plugin.embed.updated"),
  roomId: z.string(),
  embedId: z.string(),
  pluginId: z.string(),
  kind: z.string(),
  data: embedDataSchema,
});

export type PluginEmbedUpdatedEvent = z.infer<typeof pluginEmbedUpdatedEventSchema>;

export const PLUGIN_EVENT_NAME_MAX_LENGTH = 64;
export const PLUGIN_EVENT_NAME_PATTERN = /^[a-z][a-z0-9-]*(\.[a-z][a-z0-9-]*)*$/;

export const pluginEventNameSchema = z
  .string()
  .max(PLUGIN_EVENT_NAME_MAX_LENGTH)
  .regex(PLUGIN_EVENT_NAME_PATTERN);

export const pluginEventSchema = z.object({
  type: z.literal("plugin.event"),
  roomId: z.string(),
  pluginId: z.string(),
  event: pluginEventNameSchema,
  data: embedDataSchema,
});

export type PluginEvent = z.infer<typeof pluginEventSchema>;

export const roomUnreadUpdatedEventSchema = z.object({
  type: z.literal("room.unread.updated"),
  roomId: z.string(),
  unreadCount: z.number().int().nonnegative(),
  lastMessageSequence: z.number().int().nonnegative(),
  mentioned: z.boolean(),
});

export type RoomUnreadUpdatedEvent = z.infer<typeof roomUnreadUpdatedEventSchema>;

export const roomReadUpdatedEventSchema = z.object({
  type: z.literal("room.read.updated"),
  roomId: z.string(),
  lastReadSequence: z.number().int().nonnegative(),
  unreadCount: z.number().int().nonnegative(),
});

export type RoomReadUpdatedEvent = z.infer<typeof roomReadUpdatedEventSchema>;

export const roomMuteUpdatedEventSchema = z.object({
  type: z.literal("room.mute.updated"),
  roomId: z.string(),
  mutedAt: z.string().datetime().nullable(),
});

export type RoomMuteUpdatedEvent = z.infer<typeof roomMuteUpdatedEventSchema>;

/** Personal signal to refetch the directory after room visibility changes. */
export const directoryChangedEventSchema = z.object({
  type: z.literal("directory.changed"),
  roomId: z.string().optional(),
});

export type DirectoryChangedEvent = z.infer<typeof directoryChangedEventSchema>;

export const notificationEventSchema = z.object({
  type: z.enum(["notification.created", "notification.read"]),
  notificationType: z.string().optional(),
});

export type NotificationEvent = z.infer<typeof notificationEventSchema>;

export const callUpdatedEventSchema = z.object({
  type: z.literal("call.updated"),
  call: callViewSchema,
});

export type CallUpdatedEvent = z.infer<typeof callUpdatedEventSchema>;

export const realtimeEventSchema = z.discriminatedUnion("type", [
  messageCreatedEventSchema,
  messageUpdatedEventSchema,
  pluginEmbedUpdatedEventSchema,
  pluginEventSchema,
  roomUnreadUpdatedEventSchema,
  roomReadUpdatedEventSchema,
  roomMuteUpdatedEventSchema,
  directoryChangedEventSchema,
  presenceUpdatedEventSchema,
  presenceSelfUpdatedEventSchema,
  callUpdatedEventSchema,
  notificationEventSchema,
]);

export type RealtimeEvent = z.infer<typeof realtimeEventSchema>;
