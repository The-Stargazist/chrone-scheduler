import type { SerializedEvent } from "./types";

export type MonthCell = {
  date: Date;
  dayKey: string;
  inCurrentMonth: boolean;
};

export function dayKey(date: Date): string {
  return date.toDateString();
}

export function isSameDay(a: Date, b: Date): boolean {
  return dayKey(a) === dayKey(b);
}

/** Sunday-start grid, sized to whatever the month actually needs (4-6 rows x 7 cols). */
export function buildMonthGrid(year: number, month: number): MonthCell[][] {
  const firstOfMonth = new Date(year, month, 1);
  const startOffset = firstOfMonth.getDay();
  const gridStart = new Date(year, month, 1 - startOffset);
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const weeksNeeded = Math.ceil((startOffset + daysInMonth) / 7);

  const weeks: MonthCell[][] = [];
  let cursor = new Date(gridStart);
  for (let week = 0; week < weeksNeeded; week++) {
    const row: MonthCell[] = [];
    for (let day = 0; day < 7; day++) {
      row.push({
        date: new Date(cursor),
        dayKey: dayKey(cursor),
        inCurrentMonth: cursor.getMonth() === month,
      });
      cursor.setDate(cursor.getDate() + 1);
    }
    weeks.push(row);
  }
  return weeks;
}

/** The first/last dates shown in a month's grid (including overflow days). */
export function getMonthGridRange(year: number, month: number): { start: Date; end: Date } {
  const grid = buildMonthGrid(year, month);
  const lastRow = grid[grid.length - 1];
  return { start: grid[0][0].date, end: lastRow[lastRow.length - 1].date };
}

export function groupEventsByDayKey(
  events: SerializedEvent[],
): Map<string, SerializedEvent[]> {
  const map = new Map<string, SerializedEvent[]>();
  for (const event of events) {
    const key = dayKey(new Date(event.startTime));
    if (!map.has(key)) map.set(key, []);
    map.get(key)!.push(event);
  }
  return map;
}

export const HOUR_HEIGHT_PX = 60;
export const DAY_HEIGHT_PX = 24 * HOUR_HEIGHT_PX;
export const MINUTE_HEIGHT_PX = HOUR_HEIGHT_PX / 60;

/** Pixel offset from midnight for a given time, on the day-timeline grid. */
export function timeToOffsetPx(date: Date): number {
  return (date.getHours() * 60 + date.getMinutes()) * MINUTE_HEIGHT_PX;
}

/** Inverse of timeToOffsetPx, snapped to the nearest `snapMinutes` increment. */
export function offsetPxToMinutes(offsetPx: number, snapMinutes = 30): number {
  const rawMinutes = offsetPx / MINUTE_HEIGHT_PX;
  return Math.round(rawMinutes / snapMinutes) * snapMinutes;
}

export type DayEventLayout<T> = {
  event: T;
  column: number;
  columnCount: number;
};

/**
 * Assigns each event a column index + column count for the day it's on,
 * so overlapping events render side-by-side instead of stacking on top of
 * each other (same approach most calendar UIs use).
 */
export function layoutDayEvents<T extends { startTime: string; endTime: string }>(
  events: T[],
): DayEventLayout<T>[] {
  const sorted = events
    .slice()
    .sort((a, b) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime());

  const result: DayEventLayout<T>[] = [];
  let cluster: { event: T; start: number; end: number; column: number }[] = [];
  let clusterEnd = -Infinity;

  function flushCluster() {
    if (cluster.length === 0) return;
    const columnCount = Math.max(...cluster.map((c) => c.column)) + 1;
    for (const c of cluster) {
      result.push({ event: c.event, column: c.column, columnCount });
    }
    cluster = [];
  }

  for (const event of sorted) {
    const start = new Date(event.startTime).getTime();
    const end = new Date(event.endTime).getTime();

    if (start >= clusterEnd) {
      flushCluster();
      clusterEnd = end;
    } else {
      clusterEnd = Math.max(clusterEnd, end);
    }

    const columnEnds: number[] = [];
    for (const c of cluster) columnEnds[c.column] = c.end;
    let column = columnEnds.findIndex((endTime) => endTime <= start);
    if (column === -1) column = columnEnds.length;

    cluster.push({ event, start, end, column });
  }
  flushCluster();

  return result;
}

export const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

export const WEEKDAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
