import { z } from "zod";

import { isCalendarDate, weekStartIso } from "./week-dates";

/** A quarter hour, stored and transferred as seconds. */
const QUARTER_HOUR_SECONDS = 900;
/** 24 hours. */
const MAX_DAY_SECONDS = 86_400;
/** Entries returned before the caller types a search. */
export const ENTRY_LIST_LIMIT = 20;
/** Minimum trimmed length of an entry search. */
export const ENTRY_SEARCH_MIN = 3;

const durationSecondsSchema = z
  .number()
  .int()
  .positive()
  .max(MAX_DAY_SECONDS)
  .refine((value) => value % QUARTER_HOUR_SECONDS === 0);

const entryDescriptionSchema = z
  .union([
    z
      .string()
      .trim()
      .max(500)
      .transform((value) => (value === "" ? null : value)),
    z.null(),
  ])
  .optional();

const RESERVED_ROW_KEYS = new Set(["id", "title", "description", "project"]);

function refineDateKeys(row: Record<string, unknown>, ctx: z.RefinementCtx): void {
  for (const key of Object.keys(row)) {
    if (RESERVED_ROW_KEYS.has(key) || isCalendarDate(key)) {
      continue;
    }
    ctx.addIssue({ code: "custom", message: "Date key", path: [key] });
  }
}

export const saveWeekRowSchema = z
  .object({
    project: z.string().trim().min(1),
    title: z.string().trim().min(1).max(120),
    description: entryDescriptionSchema,
  })
  .catchall(durationSecondsSchema)
  .superRefine(refineDateKeys);

export const saveWeekSchema = z
  .object({
    rows: z.array(saveWeekRowSchema),
  })
  .strict()
  .refine(
    (value) => {
      const keys = value.rows.map((row) => `${row.project}\0${row.title}`);
      return new Set(keys).size === keys.length;
    },
    { message: "Duplicate title" },
  );

export type SaveWeekRow = z.infer<typeof saveWeekRowSchema>;
export type SaveWeekInput = z.infer<typeof saveWeekSchema>;

export const weekQuerySchema = z
  .object({
    week: z.string().refine(isCalendarDate).transform(weekStartIso),
  })
  .strict();

export type WeekQuery = z.infer<typeof weekQuerySchema>;

export const entrySearchQuerySchema = z
  .object({
    q: z
      .string()
      .trim()
      .optional()
      .refine(
        (value) => value === undefined || value.length === 0 || value.length >= ENTRY_SEARCH_MIN,
      ),
  })
  .strict()
  .transform((value) => ({
    q: value.q && value.q.length >= ENTRY_SEARCH_MIN ? value.q : undefined,
  }));

export type EntrySearchQuery = z.infer<typeof entrySearchQuerySchema>;

export const timesheetEntrySchema = z.object({
  id: z.string(),
  title: z.string(),
  description: z.string().nullable(),
});

export type TimesheetEntry = z.infer<typeof timesheetEntrySchema>;

export const timesheetEntryListSchema = z.array(timesheetEntrySchema);

export type TimesheetEntryList = z.infer<typeof timesheetEntryListSchema>;

export const timeProjectSchema = z.object({
  slug: z.string(),
  name: z.string(),
});

export type TimeProject = z.infer<typeof timeProjectSchema>;

export const timeRowSchema = z
  .object({
    id: z.string(),
    title: z.string(),
    description: z.string().nullable(),
    project: timeProjectSchema,
  })
  .loose()
  .superRefine((row, ctx) => {
    refineDateKeys(row, ctx);
    for (const [key, value] of Object.entries(row)) {
      if (RESERVED_ROW_KEYS.has(key)) {
        continue;
      }
      if (!durationSecondsSchema.safeParse(value).success) {
        ctx.addIssue({ code: "custom", message: "Duration", path: [key] });
      }
    }
  });

export type TimeRow = z.infer<typeof timeRowSchema>;

export const weekGridSchema = z.object({
  week: z.string(),
  rows: z.array(timeRowSchema),
});

export type WeekGrid = z.infer<typeof weekGridSchema>;
