import {
  type SaveWeekRow,
  type TimeRow,
  type WeekdayKey,
  WEEKDAY_KEYS,
  weekDates,
} from "@abinest/contracts";

export { WEEKDAY_KEYS, weekDates };
export type { WeekdayKey };

export interface DraftRow {
  key: string;
  entryId: string | null;
  projectSlug: string;
  projectName: string;
  title: string;
  description: string;
  seconds: Record<string, number | null>;
}

export function secondsAt(row: TimeRow, iso: string): number | undefined {
  const value = row[iso];
  return typeof value === "number" ? value : undefined;
}

export function draftFromRows(rows: TimeRow[], dates: string[]): DraftRow[] {
  return rows.map((row) => ({
    key: row.id,
    entryId: row.id,
    projectSlug: row.project.slug,
    projectName: row.project.name,
    title: row.title,
    description: row.description ?? "",
    seconds: Object.fromEntries(dates.map((iso) => [iso, secondsAt(row, iso) ?? null])),
  }));
}

export function toSaveRows(rows: DraftRow[], dates: string[]): SaveWeekRow[] {
  return rows.map((row) => {
    const description = row.description.trim();
    const next: Record<string, string | number | null> = {
      project: row.projectSlug,
      title: row.title.trim(),
      description: description.length > 0 ? description : null,
    };
    for (const iso of dates) {
      const seconds = row.seconds[iso];
      if (seconds != null) {
        next[iso] = seconds;
      }
    }
    return next as SaveWeekRow;
  });
}

export function snapshotOf(rows: DraftRow[], dates: string[]): string {
  return JSON.stringify(toSaveRows(rows, dates));
}

export function formatHours(seconds: number): string {
  if (seconds <= 0) {
    return "-";
  }
  const hours = seconds / 3600;
  return Number.isInteger(hours) ? String(hours) : String(hours);
}

export function hoursFromSeconds(seconds: number | null): number | null {
  if (seconds === null) {
    return null;
  }
  return seconds / 3600;
}

/** Snaps an hour entry to a quarter hour. Zero and below become an empty cell. */
export function secondsFromHours(hours: number | null): number | null {
  if (hours === null || hours <= 0) {
    return null;
  }
  const seconds = Math.round(hours * 4) * 900;
  if (seconds <= 0) {
    return null;
  }
  return Math.min(seconds, 86_400);
}
