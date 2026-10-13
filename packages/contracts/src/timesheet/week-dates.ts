import dayjs from "dayjs";
import "dayjs/locale/tr";
import customParseFormat from "dayjs/plugin/customParseFormat";
import updateLocale from "dayjs/plugin/updateLocale";
import utc from "dayjs/plugin/utc";

/** Sunday-through-Saturday keys. Sunday is the first day, matching the week picker. */
export const WEEKDAY_KEYS = [
  "sunday",
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
] as const;

export type WeekdayKey = (typeof WEEKDAY_KEYS)[number];

dayjs.extend(customParseFormat);
dayjs.extend(updateLocale);
dayjs.extend(utc);

// Naive enUS and trTR start the week on Sunday (firstDayOfWeek 6).
dayjs.updateLocale("en", { weekStart: 0 });
dayjs.updateLocale("tr", { weekStart: 0 });

function parseCalendarDate(value: string): dayjs.Dayjs | null {
  const parsed = dayjs.utc(value, "YYYY-MM-DD", true);
  if (!parsed.isValid() || parsed.format("YYYY-MM-DD") !== value) {
    return null;
  }
  return parsed;
}

/** True when `value` is a real calendar day `YYYY-MM-DD`. */
export function isCalendarDate(value: string): boolean {
  return parseCalendarDate(value) !== null;
}

/** Sunday that begins the week containing `value`. */
export function weekStartIso(value: string): string {
  const parsed = parseCalendarDate(value);
  if (!parsed) {
    throw new Error("week must be YYYY-MM-DD");
  }
  return parsed.startOf("week").format("YYYY-MM-DD");
}

/** Sunday of the viewer's current local week. */
export function currentWeekIso(): string {
  return dayjs().startOf("week").format("YYYY-MM-DD");
}

export function shiftWeek(week: string, weeks: number): string {
  return dayjs.utc(weekStartIso(week)).add(weeks, "week").format("YYYY-MM-DD");
}

export function weekDayIso(week: string, key: WeekdayKey): string {
  return dayjs.utc(weekStartIso(week)).add(WEEKDAY_KEYS.indexOf(key), "day").format("YYYY-MM-DD");
}

/** The seven calendar days of the week that contains `week`, Sunday first. */
export function weekDates(week: string): string[] {
  const start = weekStartIso(week);
  return WEEKDAY_KEYS.map((_, index) => dayjs.utc(start).add(index, "day").format("YYYY-MM-DD"));
}

/** Calendar day of a stored instant, read in UTC. */
export function calendarIso(date: Date): string {
  return dayjs.utc(date).format("YYYY-MM-DD");
}

/** Whole days from the week start to `date`. Negative when `date` is earlier. */
export function weekdayOffset(week: string, date: Date): number {
  return dayjs
    .utc(date)
    .startOf("day")
    .diff(dayjs.utc(weekStartIso(week)), "day");
}

/** Local timestamp of the week that contains `week`, for the week picker. */
export function weekTimestamp(week: string): number {
  return dayjs(weekStartIso(week)).valueOf();
}

/** Calendar week selected by the week picker. */
export function weekIsoFromTimestamp(value: number): string {
  return dayjs(value).startOf("week").format("YYYY-MM-DD");
}

export function formatWeekdayDate(week: string, key: WeekdayKey, locale: string): string {
  return dayjs(weekDayIso(week, key)).locale(locale).format("D MMM");
}

/** Noon UTC keeps the calendar day stable for offsets from -12 through +12. */
export function calendarNoon(iso: string): Date {
  return dayjs.utc(iso, "YYYY-MM-DD", true).hour(12).toDate();
}
