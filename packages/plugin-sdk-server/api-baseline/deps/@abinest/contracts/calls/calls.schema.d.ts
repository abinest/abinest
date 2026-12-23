import { z } from "zod";
export declare const callStatusSchema: z.ZodEnum<{
    RINGING: "RINGING";
    ACTIVE: "ACTIVE";
    ENDED: "ENDED";
}>;
export type CallStatus = z.infer<typeof callStatusSchema>;
export declare const callOutcomeSchema: z.ZodEnum<{
    COMPLETED: "COMPLETED";
    MISSED: "MISSED";
    DECLINED: "DECLINED";
    CANCELLED: "CANCELLED";
}>;
export type CallOutcome = z.infer<typeof callOutcomeSchema>;
export declare const callParticipantStateSchema: z.ZodEnum<{
    RINGING: "RINGING";
    MISSED: "MISSED";
    DECLINED: "DECLINED";
    JOINED: "JOINED";
    LEFT: "LEFT";
}>;
export type CallParticipantState = z.infer<typeof callParticipantStateSchema>;
export declare const callRoomKindSchema: z.ZodEnum<{
    PRIVATE: "PRIVATE";
    GROUP: "GROUP";
}>;
export type CallRoomKind = z.infer<typeof callRoomKindSchema>;
export declare const callParticipantSchema: z.ZodObject<{
    user: z.ZodObject<{
        id: z.ZodString;
        email: z.ZodEmail;
        name: z.ZodNullable<z.ZodString>;
        avatarUpdatedAt: z.ZodNullable<z.ZodUnion<readonly [z.ZodString, z.ZodDate]>>;
    }, z.core.$strip>;
    state: z.ZodEnum<{
        RINGING: "RINGING";
        MISSED: "MISSED";
        DECLINED: "DECLINED";
        JOINED: "JOINED";
        LEFT: "LEFT";
    }>;
    joinedAt: z.ZodNullable<z.ZodString>;
    leftAt: z.ZodNullable<z.ZodString>;
}, z.core.$strict>;
export type CallParticipant = z.infer<typeof callParticipantSchema>;
export declare const callViewSchema: z.ZodObject<{
    id: z.ZodString;
    roomId: z.ZodString;
    roomKind: z.ZodEnum<{
        PRIVATE: "PRIVATE";
        GROUP: "GROUP";
    }>;
    status: z.ZodEnum<{
        RINGING: "RINGING";
        ACTIVE: "ACTIVE";
        ENDED: "ENDED";
    }>;
    outcome: z.ZodNullable<z.ZodEnum<{
        COMPLETED: "COMPLETED";
        MISSED: "MISSED";
        DECLINED: "DECLINED";
        CANCELLED: "CANCELLED";
    }>>;
    callerId: z.ZodString;
    ringExpiresAt: z.ZodString;
    answeredAt: z.ZodNullable<z.ZodString>;
    endedAt: z.ZodNullable<z.ZodString>;
    createdAt: z.ZodString;
    updatedAt: z.ZodString;
    participants: z.ZodArray<z.ZodObject<{
        user: z.ZodObject<{
            id: z.ZodString;
            email: z.ZodEmail;
            name: z.ZodNullable<z.ZodString>;
            avatarUpdatedAt: z.ZodNullable<z.ZodUnion<readonly [z.ZodString, z.ZodDate]>>;
        }, z.core.$strip>;
        state: z.ZodEnum<{
            RINGING: "RINGING";
            MISSED: "MISSED";
            DECLINED: "DECLINED";
            JOINED: "JOINED";
            LEFT: "LEFT";
        }>;
        joinedAt: z.ZodNullable<z.ZodString>;
        leftAt: z.ZodNullable<z.ZodString>;
    }, z.core.$strict>>;
}, z.core.$strict>;
export type CallView = z.infer<typeof callViewSchema>;
export declare const messageCallSchema: z.ZodObject<{
    id: z.ZodString;
    outcome: z.ZodEnum<{
        COMPLETED: "COMPLETED";
        MISSED: "MISSED";
        DECLINED: "DECLINED";
        CANCELLED: "CANCELLED";
    }>;
    callerId: z.ZodString;
    answeredAt: z.ZodNullable<z.ZodString>;
    endedAt: z.ZodString;
}, z.core.$strip>;
export type MessageCall = z.infer<typeof messageCallSchema>;
export declare const callConnectionSchema: z.ZodObject<{
    token: z.ZodString;
}, z.core.$strict>;
export type CallConnection = z.infer<typeof callConnectionSchema>;
export declare const startCallResponseSchema: z.ZodObject<{
    call: z.ZodObject<{
        id: z.ZodString;
        roomId: z.ZodString;
        roomKind: z.ZodEnum<{
            PRIVATE: "PRIVATE";
            GROUP: "GROUP";
        }>;
        status: z.ZodEnum<{
            RINGING: "RINGING";
            ACTIVE: "ACTIVE";
            ENDED: "ENDED";
        }>;
        outcome: z.ZodNullable<z.ZodEnum<{
            COMPLETED: "COMPLETED";
            MISSED: "MISSED";
            DECLINED: "DECLINED";
            CANCELLED: "CANCELLED";
        }>>;
        callerId: z.ZodString;
        ringExpiresAt: z.ZodString;
        answeredAt: z.ZodNullable<z.ZodString>;
        endedAt: z.ZodNullable<z.ZodString>;
        createdAt: z.ZodString;
        updatedAt: z.ZodString;
        participants: z.ZodArray<z.ZodObject<{
            user: z.ZodObject<{
                id: z.ZodString;
                email: z.ZodEmail;
                name: z.ZodNullable<z.ZodString>;
                avatarUpdatedAt: z.ZodNullable<z.ZodUnion<readonly [z.ZodString, z.ZodDate]>>;
            }, z.core.$strip>;
            state: z.ZodEnum<{
                RINGING: "RINGING";
                MISSED: "MISSED";
                DECLINED: "DECLINED";
                JOINED: "JOINED";
                LEFT: "LEFT";
            }>;
            joinedAt: z.ZodNullable<z.ZodString>;
            leftAt: z.ZodNullable<z.ZodString>;
        }, z.core.$strict>>;
    }, z.core.$strict>;
    connection: z.ZodObject<{
        token: z.ZodString;
    }, z.core.$strict>;
}, z.core.$strict>;
export type StartCallResponse = z.infer<typeof startCallResponseSchema>;
export declare const acceptCallResponseSchema: z.ZodObject<{
    call: z.ZodObject<{
        id: z.ZodString;
        roomId: z.ZodString;
        roomKind: z.ZodEnum<{
            PRIVATE: "PRIVATE";
            GROUP: "GROUP";
        }>;
        status: z.ZodEnum<{
            RINGING: "RINGING";
            ACTIVE: "ACTIVE";
            ENDED: "ENDED";
        }>;
        outcome: z.ZodNullable<z.ZodEnum<{
            COMPLETED: "COMPLETED";
            MISSED: "MISSED";
            DECLINED: "DECLINED";
            CANCELLED: "CANCELLED";
        }>>;
        callerId: z.ZodString;
        ringExpiresAt: z.ZodString;
        answeredAt: z.ZodNullable<z.ZodString>;
        endedAt: z.ZodNullable<z.ZodString>;
        createdAt: z.ZodString;
        updatedAt: z.ZodString;
        participants: z.ZodArray<z.ZodObject<{
            user: z.ZodObject<{
                id: z.ZodString;
                email: z.ZodEmail;
                name: z.ZodNullable<z.ZodString>;
                avatarUpdatedAt: z.ZodNullable<z.ZodUnion<readonly [z.ZodString, z.ZodDate]>>;
            }, z.core.$strip>;
            state: z.ZodEnum<{
                RINGING: "RINGING";
                MISSED: "MISSED";
                DECLINED: "DECLINED";
                JOINED: "JOINED";
                LEFT: "LEFT";
            }>;
            joinedAt: z.ZodNullable<z.ZodString>;
            leftAt: z.ZodNullable<z.ZodString>;
        }, z.core.$strict>>;
    }, z.core.$strict>;
    connection: z.ZodObject<{
        token: z.ZodString;
    }, z.core.$strict>;
}, z.core.$strict>;
export type AcceptCallResponse = z.infer<typeof acceptCallResponseSchema>;
export declare const acceptCallSchema: z.ZodObject<{
    endActive: z.ZodOptional<z.ZodBoolean>;
}, z.core.$strict>;
export type AcceptCallInput = z.infer<typeof acceptCallSchema>;
export declare const joinCallSchema: z.ZodObject<{
    endActive: z.ZodOptional<z.ZodBoolean>;
}, z.core.$strict>;
export type JoinCallInput = AcceptCallInput;
export declare const callLiveListSchema: z.ZodObject<{
    calls: z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        roomId: z.ZodString;
        roomKind: z.ZodEnum<{
            PRIVATE: "PRIVATE";
            GROUP: "GROUP";
        }>;
        status: z.ZodEnum<{
            RINGING: "RINGING";
            ACTIVE: "ACTIVE";
            ENDED: "ENDED";
        }>;
        outcome: z.ZodNullable<z.ZodEnum<{
            COMPLETED: "COMPLETED";
            MISSED: "MISSED";
            DECLINED: "DECLINED";
            CANCELLED: "CANCELLED";
        }>>;
        callerId: z.ZodString;
        ringExpiresAt: z.ZodString;
        answeredAt: z.ZodNullable<z.ZodString>;
        endedAt: z.ZodNullable<z.ZodString>;
        createdAt: z.ZodString;
        updatedAt: z.ZodString;
        participants: z.ZodArray<z.ZodObject<{
            user: z.ZodObject<{
                id: z.ZodString;
                email: z.ZodEmail;
                name: z.ZodNullable<z.ZodString>;
                avatarUpdatedAt: z.ZodNullable<z.ZodUnion<readonly [z.ZodString, z.ZodDate]>>;
            }, z.core.$strip>;
            state: z.ZodEnum<{
                RINGING: "RINGING";
                MISSED: "MISSED";
                DECLINED: "DECLINED";
                JOINED: "JOINED";
                LEFT: "LEFT";
            }>;
            joinedAt: z.ZodNullable<z.ZodString>;
            leftAt: z.ZodNullable<z.ZodString>;
        }, z.core.$strict>>;
    }, z.core.$strict>>;
}, z.core.$strict>;
export type CallLiveList = z.infer<typeof callLiveListSchema>;
export declare const CALL_MISSED_NOTIFICATION_TYPE: "call.missed";
export declare const callMissedNotificationDataSchema: z.ZodObject<{
    callId: z.ZodString;
    roomId: z.ZodString;
    callerId: z.ZodString;
    callerName: z.ZodNullable<z.ZodString>;
    callerEmail: z.ZodString;
    roomKind: z.ZodOptional<z.ZodEnum<{
        PRIVATE: "PRIVATE";
        GROUP: "GROUP";
    }>>;
    roomName: z.ZodOptional<z.ZodNullable<z.ZodString>>;
}, z.core.$strip>;
export type CallMissedNotificationData = z.infer<typeof callMissedNotificationDataSchema>;
