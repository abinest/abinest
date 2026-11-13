import {
  calendarIso,
  calendarNoon,
  type TimeRow,
  type WeekdayKey,
  weekDayIso,
} from "@abinest/contracts";

export interface SheetCell {
  seconds: number;
  date: Date;
  entry: { id: string; title: string; description: string | null };
  project: { slug: string; name: string };
}

export function weekDayDate(week: string, key: WeekdayKey): Date {
  return calendarNoon(weekDayIso(week, key));
}

export function toTimeRows(sheets: SheetCell[]): TimeRow[] {
  const byId = new Map<string, TimeRow>();

  for (const sheet of sheets) {
    const iso = calendarIso(sheet.date);
    const row: TimeRow = byId.get(sheet.entry.id) ?? {
      id: sheet.entry.id,
      title: sheet.entry.title,
      description: sheet.entry.description,
      project: sheet.project,
    };
    (row as Record<string, unknown>)[iso] = sheet.seconds;
    byId.set(sheet.entry.id, row);
  }

  return [...byId.values()].sort((left, right) => {
    const byProject = left.project.name.localeCompare(right.project.name, "tr");
    if (byProject !== 0) {
      return byProject;
    }
    const byTitle = left.title.localeCompare(right.title, "tr");
    if (byTitle !== 0) {
      return byTitle;
    }
    return left.id.localeCompare(right.id);
  });
}
