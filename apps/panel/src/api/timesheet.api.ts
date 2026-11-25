import {
  type SaveWeekInput,
  type TimesheetEntryList,
  type WeekGrid,
  saveWeekSchema,
  timesheetEntryListSchema,
  weekGridSchema,
} from "@abinest/contracts";

import { http } from "./http";

/** Timesheet week across the caller's projects. Responses are checked against the shared contracts. */
export const timesheetApi = {
  async get(week: string): Promise<WeekGrid> {
    const { data } = await http.get<unknown>("/timesheet", {
      params: { week },
    });
    return weekGridSchema.parse(data);
  },

  async entries(slug: string, q?: string): Promise<TimesheetEntryList> {
    const { data } = await http.get<unknown>(
      `/timesheet/projects/${encodeURIComponent(slug)}/entries`,
      { params: q ? { q } : undefined },
    );
    return timesheetEntryListSchema.parse(data);
  },

  async save(week: string, input: SaveWeekInput): Promise<WeekGrid> {
    const body = saveWeekSchema.parse(input);
    const { data } = await http.put<unknown>("/timesheet", body, {
      params: { week },
    });
    return weekGridSchema.parse(data);
  },
};
