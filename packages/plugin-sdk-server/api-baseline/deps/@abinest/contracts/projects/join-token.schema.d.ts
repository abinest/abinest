import { z } from "zod";
/** How long a join token stays usable, measured from creation. */
export declare const joinTokenDurationSchema: z.ZodEnum<{
    unlimited: "unlimited";
    "30d": "30d";
    "7d": "7d";
    "1d": "1d";
    "1h": "1h";
}>;
export type JoinTokenDuration = z.infer<typeof joinTokenDurationSchema>;
export declare const JOIN_TOKEN_DURATION_MS: Readonly<Record<JoinTokenDuration, number | null>>;
export declare function isJoinTokenDurationAllowed(duration: JoinTokenDuration, max: JoinTokenDuration): boolean;
export declare function allowedJoinTokenDurations(max: JoinTokenDuration): JoinTokenDuration[];
export declare const createJoinTokenSchema: z.ZodObject<{
    duration: z.ZodEnum<{
        unlimited: "unlimited";
        "30d": "30d";
        "7d": "7d";
        "1d": "1d";
        "1h": "1h";
    }>;
}, z.core.$strict>;
export type CreateJoinTokenInput = z.infer<typeof createJoinTokenSchema>;
export declare const joinTokenStatusSchema: z.ZodEnum<{
    active: "active";
    expired: "expired";
    revoked: "revoked";
}>;
export type JoinTokenStatus = z.infer<typeof joinTokenStatusSchema>;
export declare const joinTokenSchema: z.ZodObject<{
    id: z.ZodString;
    token: z.ZodString;
    expiresAt: z.ZodNullable<z.ZodString>;
    status: z.ZodEnum<{
        active: "active";
        expired: "expired";
        revoked: "revoked";
    }>;
    createdAt: z.ZodString;
}, z.core.$strip>;
export type JoinToken = z.infer<typeof joinTokenSchema>;
export declare const joinTokenListSchema: z.ZodObject<{
    data: z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        token: z.ZodString;
        expiresAt: z.ZodNullable<z.ZodString>;
        status: z.ZodEnum<{
            active: "active";
            expired: "expired";
            revoked: "revoked";
        }>;
        createdAt: z.ZodString;
    }, z.core.$strip>>;
}, z.core.$strip>;
export type JoinTokenList = z.infer<typeof joinTokenListSchema>;
export declare const projectMemberSchema: z.ZodObject<{
    userId: z.ZodString;
    email: z.ZodString;
    name: z.ZodNullable<z.ZodString>;
    role: z.ZodEnum<{
        ADMIN: "ADMIN";
        MEMBER: "MEMBER";
    }>;
}, z.core.$strict>;
export type ProjectMember = z.infer<typeof projectMemberSchema>;
export declare const projectMemberListSchema: z.ZodObject<{
    data: z.ZodArray<z.ZodObject<{
        userId: z.ZodString;
        email: z.ZodString;
        name: z.ZodNullable<z.ZodString>;
        role: z.ZodEnum<{
            ADMIN: "ADMIN";
            MEMBER: "MEMBER";
        }>;
    }, z.core.$strict>>;
}, z.core.$strip>;
export type ProjectMemberList = z.infer<typeof projectMemberListSchema>;
export declare const joinTokenPreviewSchema: z.ZodObject<{
    projectName: z.ZodString;
}, z.core.$strip>;
export type JoinTokenPreview = z.infer<typeof joinTokenPreviewSchema>;
