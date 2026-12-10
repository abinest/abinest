import { z } from "zod";

import { callViewSchema } from "../calls/calls.schema";
import { messageSchema } from "../messages/message.schema";
import { PLUGIN_ID_PATTERN } from "../plugins/manifest.schema";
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

export const PLUGIN_EVENT_NAME_MAX_LENGTH = 64;
export const PLUGIN_EVENT_NAME_PATTERN = /^[a-z][a-z0-9-]*(\.[a-z][a-z0-9-]*)*$/;

export const pluginEventNameSchema = z
  .string()
  .max(PLUGIN_EVENT_NAME_MAX_LENGTH)
  .regex(PLUGIN_EVENT_NAME_PATTERN);

export const PLUGIN_EVENT_DATA_MAX_BYTES = 64 * 1024;

const utf8 = new TextEncoder();

export const pluginEventDataSchema = z
  .record(z.string(), z.json())
  .refine((data) => utf8.encode(JSON.stringify(data)).length <= PLUGIN_EVENT_DATA_MAX_BYTES, {
    message: `data must encode to at most ${PLUGIN_EVENT_DATA_MAX_BYTES} bytes`,
  });

export type PluginEventData = z.infer<typeof pluginEventDataSchema>;

// None of these may admit ":", which separates them inside a Socket.IO room name.
export const PLUGIN_CHANNEL_NAME_PATTERN = /^[a-z][a-z0-9-]{0,31}$/;
export const PLUGIN_CHANNEL_KEY_PATTERN = /^[A-Za-z0-9_-]{1,128}$/;
export const PLUGIN_CHANNEL_ROOM_ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;

export const pluginChannelNameSchema = z.string().regex(PLUGIN_CHANNEL_NAME_PATTERN);
export const pluginChannelKeySchema = z.string().regex(PLUGIN_CHANNEL_KEY_PATTERN);
export const pluginChannelRoomIdSchema = z.string().regex(PLUGIN_CHANNEL_ROOM_ID_PATTERN);

export const pluginChannelSubscribeSchema = z
  .object({
    pluginId: z.string().regex(PLUGIN_ID_PATTERN),
    channel: pluginChannelNameSchema,
    roomId: pluginChannelRoomIdSchema.optional(),
    key: pluginChannelKeySchema.optional(),
  })
  .strict();

export type PluginChannelSubscribeInput = z.infer<typeof pluginChannelSubscribeSchema>;

export const pluginChannelUnsubscribeSchema = pluginChannelSubscribeSchema;

export type PluginChannelUnsubscribeInput = z.infer<typeof pluginChannelUnsubscribeSchema>;

export const pluginChannelRefusalSchema = z.enum(["denied", "unavailable"]);

export type PluginChannelRefusal = z.infer<typeof pluginChannelRefusalSchema>;

export const pluginChannelAckSchema = z.discriminatedUnion("ok", [
  z.object({ ok: z.literal(true) }).strict(),
  z.object({ ok: z.literal(false), reason: pluginChannelRefusalSchema }).strict(),
]);

export type PluginChannelAck = z.infer<typeof pluginChannelAckSchema>;

const pluginChannelAddressShape = {
  pluginId: z.string().regex(PLUGIN_ID_PATTERN),
  channel: pluginChannelNameSchema,
  roomId: pluginChannelRoomIdSchema.nullable(),
  key: pluginChannelKeySchema.nullable(),
};

export const pluginChannelEventSchema = z.object({
  type: z.literal("plugin.channel.event"),
  ...pluginChannelAddressShape,
  event: pluginEventNameSchema,
  data: pluginEventDataSchema,
});

export type PluginChannelEvent = z.infer<typeof pluginChannelEventSchema>;

export const pluginChannelEndedReasonSchema = z.enum([
  "kicked",
  "closed",
  "revoked",
  "unavailable",
]);

export type PluginChannelEndedReason = z.infer<typeof pluginChannelEndedReasonSchema>;

export const pluginChannelEndedEventSchema = z.object({
  type: z.literal("plugin.channel.ended"),
  ...pluginChannelAddressShape,
  reason: pluginChannelEndedReasonSchema,
});

export type PluginChannelEndedEvent = z.infer<typeof pluginChannelEndedEventSchema>;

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
  pluginChannelEventSchema,
  pluginChannelEndedEventSchema,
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
