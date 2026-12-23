import "dayjs/locale/tr";
/** Sunday-through-Saturday keys. Sunday is the first day, matching the week picker. */
export declare const WEEKDAY_KEYS: readonly ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
export type WeekdayKey = (typeof WEEKDAY_KEYS)[number];
/** True when `value` is a real calendar day `YYYY-MM-DD`. */
export declare function isCalendarDate(value: string): boolean;
/** Sunday that begins the week containing `value`. */
export declare function weekStartIso(value: string): string;
/** Sunday of the viewer's current local week. */
export declare function currentWeekIso(): string;
export declare function shiftWeek(week: string, weeks: number): string;
export declare function weekDayIso(week: string, key: WeekdayKey): string;
/** The seven calendar days of the week that contains `week`, Sunday first. */
export declare function weekDates(week: string): string[];
/** Calendar day of a stored instant, read in UTC. */
export declare function calendarIso(date: Date): string;
/** Whole days from the week start to `date`. Negative when `date` is earlier. */
export declare function weekdayOffset(week: string, date: Date): number;
/** Local timestamp of the week that contains `week`, for the week picker. */
export declare function weekTimestamp(week: string): number;
/** Calendar week selected by the week picker. */
export declare function weekIsoFromTimestamp(value: number): string;
export declare function formatWeekdayDate(week: string, key: WeekdayKey, locale: string): string;
/** Noon UTC keeps the calendar day stable for offsets from -12 through +12. */
export declare function calendarNoon(iso: string): Date;
