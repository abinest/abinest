import { z } from "zod";

import { messageAuthorSchema, roomKindSchema } from "../rooms/room.schema";

export const callStatusSchema = z.enum(["RINGING", "ACTIVE", "ENDED"]);

export type CallStatus = z.infer<typeof callStatusSchema>;

export const callOutcomeSchema = z.enum(["COMPLETED", "MISSED", "DECLINED", "CANCELLED"]);

export type CallOutcome = z.infer<typeof callOutcomeSchema>;

export const callParticipantStateSchema = z.enum([
  "RINGING",
  "JOINED",
  "LEFT",
  "DECLINED",
  "MISSED",
]);

export type CallParticipantState = z.infer<typeof callParticipantStateSchema>;

export const callRoomKindSchema = roomKindSchema.extract(["PRIVATE", "GROUP"]);

export type CallRoomKind = z.infer<typeof callRoomKindSchema>;

export const callParticipantSchema = z
  .object({
    user: messageAuthorSchema,
    state: callParticipantStateSchema,
    joinedAt: z.string().datetime().nullable(),
    leftAt: z.string().datetime().nullable(),
  })
  .strict();

export type CallParticipant = z.infer<typeof callParticipantSchema>;

export const callViewSchema = z
  .object({
    id: z.string().min(1),
    roomId: z.string().min(1),
    roomKind: callRoomKindSchema,
    status: callStatusSchema,
    outcome: callOutcomeSchema.nullable(),
    callerId: z.string().min(1),
    ringExpiresAt: z.string().datetime(),
    answeredAt: z.string().datetime().nullable(),
    endedAt: z.string().datetime().nullable(),
    createdAt: z.string().datetime(),
    updatedAt: z.string().datetime(),
    participants: z.array(callParticipantSchema),
  })
  .strict();

export type CallView = z.infer<typeof callViewSchema>;

export const messageCallSchema = z.object({
  id: z.string().min(1),
  outcome: callOutcomeSchema,
  callerId: z.string().min(1),
  answeredAt: z.string().datetime().nullable(),
  endedAt: z.string().datetime(),
});

export type MessageCall = z.infer<typeof messageCallSchema>;

export const callConnectionSchema = z
  .object({
    token: z.string().min(1),
  })
  .strict();

export type CallConnection = z.infer<typeof callConnectionSchema>;

export const startCallResponseSchema = z
  .object({
    call: callViewSchema,
    connection: callConnectionSchema,
  })
  .strict();

export type StartCallResponse = z.infer<typeof startCallResponseSchema>;

export const acceptCallResponseSchema = startCallResponseSchema;

export type AcceptCallResponse = z.infer<typeof acceptCallResponseSchema>;

export const acceptCallSchema = z
  .object({
    endActive: z.boolean().optional(),
  })
  .strict();

export type AcceptCallInput = z.infer<typeof acceptCallSchema>;

export const joinCallSchema = acceptCallSchema;

export type JoinCallInput = AcceptCallInput;

export const callLiveListSchema = z
  .object({
    calls: z.array(callViewSchema),
  })
  .strict();

export type CallLiveList = z.infer<typeof callLiveListSchema>;

export const CALL_MISSED_NOTIFICATION_TYPE = "call.missed" as const;

export const callMissedNotificationDataSchema = z.object({
  callId: z.string().min(1),
  roomId: z.string().min(1),
  callerId: z.string().min(1),
  callerName: z.string().nullable(),
  callerEmail: z.string().min(1),
  // Optional because rows stored before group calls lack them.
  roomKind: callRoomKindSchema.optional(),
  roomName: z.string().nullable().optional(),
});

export type CallMissedNotificationData = z.infer<typeof callMissedNotificationDataSchema>;
