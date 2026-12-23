import { z } from "zod";
/** Entries returned before the caller types a search. */
export declare const ENTRY_LIST_LIMIT = 20;
/** Minimum trimmed length of an entry search. */
export declare const ENTRY_SEARCH_MIN = 3;
export declare const saveWeekRowSchema: z.ZodObject<{
    project: z.ZodString;
    title: z.ZodString;
    description: z.ZodOptional<z.ZodUnion<readonly [z.ZodPipe<z.ZodString, z.ZodTransform<string | null, string>>, z.ZodNull]>>;
}, z.core.$catchall<z.ZodNumber>>;
export declare const saveWeekSchema: z.ZodObject<{
    rows: z.ZodArray<z.ZodObject<{
        project: z.ZodString;
        title: z.ZodString;
        description: z.ZodOptional<z.ZodUnion<readonly [z.ZodPipe<z.ZodString, z.ZodTransform<string | null, string>>, z.ZodNull]>>;
    }, z.core.$catchall<z.ZodNumber>>>;
}, z.core.$strict>;
export type SaveWeekRow = z.infer<typeof saveWeekRowSchema>;
export type SaveWeekInput = z.infer<typeof saveWeekSchema>;
export declare const weekQuerySchema: z.ZodObject<{
    week: z.ZodPipe<z.ZodString, z.ZodTransform<string, string>>;
}, z.core.$strict>;
export type WeekQuery = z.infer<typeof weekQuerySchema>;
export declare const entrySearchQuerySchema: z.ZodPipe<z.ZodObject<{
    q: z.ZodOptional<z.ZodString>;
}, z.core.$strict>, z.ZodTransform<{
    q: string | undefined;
}, {
    q?: string | undefined;
}>>;
export type EntrySearchQuery = z.infer<typeof entrySearchQuerySchema>;
export declare const timesheetEntrySchema: z.ZodObject<{
    id: z.ZodString;
    title: z.ZodString;
    description: z.ZodNullable<z.ZodString>;
}, z.core.$strip>;
export type TimesheetEntry = z.infer<typeof timesheetEntrySchema>;
export declare const timesheetEntryListSchema: z.ZodArray<z.ZodObject<{
    id: z.ZodString;
    title: z.ZodString;
    description: z.ZodNullable<z.ZodString>;
}, z.core.$strip>>;
export type TimesheetEntryList = z.infer<typeof timesheetEntryListSchema>;
export declare const timeProjectSchema: z.ZodObject<{
    slug: z.ZodString;
    name: z.ZodString;
}, z.core.$strip>;
export type TimeProject = z.infer<typeof timeProjectSchema>;
export declare const timeRowSchema: z.ZodObject<{
    id: z.ZodString;
    title: z.ZodString;
    description: z.ZodNullable<z.ZodString>;
    project: z.ZodObject<{
        slug: z.ZodString;
        name: z.ZodString;
    }, z.core.$strip>;
}, z.core.$loose>;
export type TimeRow = z.infer<typeof timeRowSchema>;
export declare const weekGridSchema: z.ZodObject<{
    week: z.ZodString;
    rows: z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        title: z.ZodString;
        description: z.ZodNullable<z.ZodString>;
        project: z.ZodObject<{
            slug: z.ZodString;
            name: z.ZodString;
        }, z.core.$strip>;
    }, z.core.$loose>>;
}, z.core.$strip>;
export type WeekGrid = z.infer<typeof weekGridSchema>;
