import { z } from "zod";
export declare const peopleSearchQuerySchema: z.ZodObject<{
    search: z.ZodString;
}, z.core.$strict>;
export type PeopleSearchQuery = z.infer<typeof peopleSearchQuerySchema>;
export declare const personSchema: z.ZodObject<{
    id: z.ZodString;
    email: z.ZodEmail;
    name: z.ZodNullable<z.ZodString>;
    avatarUpdatedAt: z.ZodNullable<z.ZodUnion<readonly [z.ZodString, z.ZodDate]>>;
}, z.core.$strict>;
export type Person = z.infer<typeof personSchema>;
export declare const peopleSearchResponseSchema: z.ZodObject<{
    data: z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        email: z.ZodEmail;
        name: z.ZodNullable<z.ZodString>;
        avatarUpdatedAt: z.ZodNullable<z.ZodUnion<readonly [z.ZodString, z.ZodDate]>>;
    }, z.core.$strict>>;
}, z.core.$strip>;
export type PeopleSearchResponse = z.infer<typeof peopleSearchResponseSchema>;
