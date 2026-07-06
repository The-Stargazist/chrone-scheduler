import { dayKey } from "./calendarUtils";
import type { SerializedEvent } from "./types";

export type RecurrenceRule = {
  freq: "DAILY" | "WEEKLY";
  interval: number;
  count?: number;
  until?: Date;
  byDay?: number[]; // 0=Sun..6=Sat
};

const DAY_CODES = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"];

export function parseRecurrenceRule(rule: string): RecurrenceRule | null {
  const map = new Map<string, string>();
  for (const part of rule.split(";")) {
    const [key, value] = part.split("=");
    if (key && value) map.set(key.toUpperCase(), value);
  }
  const freq = map.get("FREQ");
  if (freq !== "DAILY" && freq !== "WEEKLY") return null;

  const interval = map.has("INTERVAL") ? parseInt(map.get("INTERVAL")!, 10) : 1;
  const count = map.has("COUNT") ? parseInt(map.get("COUNT")!, 10) : undefined;
  const until = map.has("UNTIL") ? new Date(`${map.get("UNTIL")}T23:59:59`) : undefined;
  const byDay = map.has("BYDAY")
    ? map
        .get("BYDAY")!
        .split(",")
        .map((code) => DAY_CODES.indexOf(code.toUpperCase()))
        .filter((n) => n >= 0)
    : undefined;

  return { freq, interval: interval || 1, count, until, byDay };
}

export function formatRecurrenceRule(rule: RecurrenceRule): string {
  const parts = [`FREQ=${rule.freq}`];
  if (rule.interval && rule.interval !== 1) parts.push(`INTERVAL=${rule.interval}`);
  if (rule.count !== undefined) parts.push(`COUNT=${rule.count}`);
  if (rule.until) parts.push(`UNTIL=${rule.until.toISOString().slice(0, 10)}`);
  if (rule.byDay?.length) parts.push(`BYDAY=${rule.byDay.map((d) => DAY_CODES[d]).join(",")}`);
  return parts.join(";");
}

/**
 * Generates occurrence start/end times for a recurring series within
 * [rangeStart, rangeEnd], based on the master's own startTime/endTime as
 * the anchor (occurrence #1). Includes the master's own occurrence if it
 * falls in range — callers that already render the master row separately
 * should filter it out by date.
 */
export function materializeOccurrences(
  master: { startTime: Date; endTime: Date; recurrenceRule: string },
  rangeStart: Date,
  rangeEnd: Date,
): { startTime: Date; endTime: Date }[] {
  const rule = parseRecurrenceRule(master.recurrenceRule);
  if (!rule) return [];

  const durationMs = master.endTime.getTime() - master.startTime.getTime();
  const results: { startTime: Date; endTime: Date }[] = [];
  const useByDayStep = rule.freq === "WEEKLY" && rule.byDay && rule.byDay.length > 0;

  const cursor = new Date(master.startTime);
  let occurrenceIndex = 0;
  let safety = 0;
  const SAFETY_LIMIT = 3000;

  while (safety++ < SAFETY_LIMIT) {
    if (rule.until && cursor.getTime() > rule.until.getTime()) break;
    if (cursor.getTime() > rangeEnd.getTime()) break;

    const matchesByDay = useByDayStep ? rule.byDay!.includes(cursor.getDay()) : true;

    if (matchesByDay) {
      if (rule.count !== undefined && occurrenceIndex >= rule.count) break;
      if (cursor.getTime() >= rangeStart.getTime()) {
        results.push({
          startTime: new Date(cursor),
          endTime: new Date(cursor.getTime() + durationMs),
        });
      }
      occurrenceIndex++;
    }

    if (useByDayStep) {
      cursor.setDate(cursor.getDate() + 1);
    } else if (rule.freq === "DAILY") {
      cursor.setDate(cursor.getDate() + rule.interval);
    } else {
      cursor.setDate(cursor.getDate() + 7 * rule.interval);
    }
  }

  return results;
}

/**
 * Expands recurring master events into virtual occurrence instances for
 * display within [rangeStart, rangeEnd]. Virtual instances get a synthetic
 * id ("<masterId>::<isoStart>") — they don't exist as DB rows until a user
 * edits/deletes one, which detaches it into a real exception row. Dates
 * already covered by a real exception row (edited or cancelled instance)
 * are skipped so they aren't rendered twice.
 */
export function expandRecurringEvents(
  events: SerializedEvent[],
  rangeStart: Date,
  rangeEnd: Date,
): SerializedEvent[] {
  const masters = events.filter((e) => e.recurrenceRule && !e.recurrenceParentId);
  const result = events.filter((e) => !e.isCancelled);

  for (const master of masters) {
    if (!master.recurrenceRule) continue;
    const exceptions = events.filter((e) => e.recurrenceParentId === master.id);
    const exceptionDayKeys = new Set(
      exceptions
        .map((e) => (e.exceptionDate ? dayKey(new Date(e.exceptionDate)) : null))
        .filter((k): k is string => k !== null),
    );
    const masterDayKey = dayKey(new Date(master.startTime));

    const occurrences = materializeOccurrences(
      {
        startTime: new Date(master.startTime),
        endTime: new Date(master.endTime),
        recurrenceRule: master.recurrenceRule,
      },
      rangeStart,
      rangeEnd,
    );

    for (const occ of occurrences) {
      const key = dayKey(occ.startTime);
      if (key === masterDayKey) continue; // that's the master row itself
      if (exceptionDayKeys.has(key)) continue; // a real exception row already covers this date

      result.push({
        ...master,
        id: `${master.id}::${occ.startTime.toISOString()}`,
        startTime: occ.startTime.toISOString(),
        endTime: occ.endTime.toISOString(),
        recurrenceRule: null,
        recurrenceParentId: master.id,
      });
    }
  }

  return result;
}

export function isVirtualInstanceId(id: string): boolean {
  return id.includes("::");
}

export function splitVirtualId(id: string): { masterId: string; occurrenceIso: string } | null {
  const idx = id.indexOf("::");
  if (idx === -1) return null;
  return { masterId: id.slice(0, idx), occurrenceIso: id.slice(idx + 2) };
}

export const WEEKDAY_NAMES = [
  "sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday",
];

/**
 * Small local models are also unreliable at "find the next occurrence of
 * weekday X" arithmetic — they sometimes anchor a "every Monday" series on
 * a date that isn't actually a Monday. Snap forward (keeping the guessed
 * time-of-day) to the nearest date matching one of byDay, if it doesn't
 * already.
 */
export function snapToNextByDay(date: Date, byDay: number[]): Date {
  if (byDay.includes(date.getDay())) return date;
  const snapped = new Date(date);
  for (let i = 0; i < 7; i++) {
    snapped.setDate(snapped.getDate() + 1);
    if (byDay.includes(snapped.getDay())) return snapped;
  }
  return date;
}

type BaseRule = Omit<RecurrenceRule, "count" | "until">;

function detectBasePattern(lower: string): BaseRule | null {
  if (/every other day|every alternate day|every second day/.test(lower)) {
    return { freq: "DAILY", interval: 2 };
  }

  const everyNDays = lower.match(/every (\d+) days?/);
  if (everyNDays) {
    return { freq: "DAILY", interval: parseInt(everyNDays[1], 10) };
  }

  if (/every day\b/.test(lower)) {
    return { freq: "DAILY", interval: 1 };
  }

  for (let i = 0; i < WEEKDAY_NAMES.length; i++) {
    const name = WEEKDAY_NAMES[i];
    if (new RegExp(`every (${name}|${name.slice(0, 3)})\\b`).test(lower)) {
      return { freq: "WEEKLY", interval: 1, byDay: [i] };
    }
  }

  if (/every week\b/.test(lower)) {
    return { freq: "WEEKLY", interval: 1 };
  }

  return null;
}

/** Total span, in days, of a "for the next/following N days/weeks" bound — null if none found. */
function detectBoundDays(lower: string): number | null {
  const days = lower.match(/for (?:the )?(?:next|following) (\d+) days?/);
  if (days) return parseInt(days[1], 10);

  const weeks = lower.match(/for (?:the )?(?:next|following) (\d+) weeks?/);
  if (weeks) return parseInt(weeks[1], 10) * 7;

  if (/for (?:the )?(?:next|following) week\b/.test(lower)) return 7;

  return null;
}

/**
 * Deterministically detects recurrence phrasing in raw chat text and
 * builds a RecurrenceRule from it — kept out of the LLM's hands entirely,
 * since a small local model reliably producing a correctly-formatted
 * custom rule string is not something to bet on. Composes a base pattern
 * ("every other day", "every Monday", ...) with an optional duration bound
 * ("for the next 2 weeks") into a COUNT, so more phrasing combinations are
 * easy to add without touching the composition logic.
 */
export function detectRecurrencePhrase(text: string): RecurrenceRule | null {
  const lower = text.toLowerCase();
  const base = detectBasePattern(lower);
  const boundDays = detectBoundDays(lower);

  if (!base && boundDays === null) return null;

  const effectiveBase: BaseRule = base ?? { freq: "DAILY", interval: 1 };

  if (boundDays !== null) {
    const cycleDays = effectiveBase.freq === "DAILY" ? effectiveBase.interval : 7 * effectiveBase.interval;
    const count = Math.max(1, Math.ceil(boundDays / cycleDays));
    return { ...effectiveBase, count };
  }

  return effectiveBase;
}

const RECURRENCE_PHRASE_PATTERN = new RegExp(
  [
    "every other day",
    "every alternate day",
    "every second day",
    "every \\d+ days?",
    "every day",
    ...WEEKDAY_NAMES.flatMap((n) => [`every ${n}`, `every ${n.slice(0, 3)}`]),
    "every week",
    "for (?:the )?(?:next|following) \\d+ days?",
    "for (?:the )?(?:next|following) \\d+ weeks?",
    "for (?:the )?(?:next|following) week",
  ].join("|"),
  "gi",
);

/**
 * The model is told not to include recurrence phrasing in the title, but
 * doesn't reliably comply ("Gym every alternate day for the following
 * week" instead of "Gym"). Strip it deterministically rather than trusting
 * compliance. Falls back to the original title if stripping would leave
 * nothing.
 */
export function stripRecurrencePhrasing(title: string): string {
  const stripped = title
    .replace(RECURRENCE_PHRASE_PATTERN, "")
    .replace(/\s{2,}/g, " ")
    .trim()
    .replace(/^[\s,.-]+|[\s,.-]+$/g, "")
    .trim();
  return stripped || title;
}

/**
 * Splits a recurring series at `splitDate` for a "this and future" edit:
 * the old rule is capped the day before, and a new rule (for a new master
 * row starting at splitDate) continues with the same pattern. If the old
 * rule had a COUNT, the new rule's count is reduced by however many
 * occurrences already happened before the split.
 */
export function splitRuleAtDate(
  oldRule: RecurrenceRule,
  oldMasterStart: Date,
  splitDate: Date,
): { oldRuleUpdated: RecurrenceRule; newRule: RecurrenceRule } {
  const dayBeforeSplit = new Date(splitDate);
  dayBeforeSplit.setDate(dayBeforeSplit.getDate() - 1);
  dayBeforeSplit.setHours(23, 59, 59, 999);

  const oldRuleUpdated: RecurrenceRule = { ...oldRule, until: dayBeforeSplit, count: undefined };

  let newRule: RecurrenceRule = { ...oldRule };
  if (oldRule.count !== undefined) {
    const unboundedRule: RecurrenceRule = { ...oldRule, count: undefined, until: undefined };
    const occurrencesBefore = materializeOccurrences(
      {
        startTime: oldMasterStart,
        endTime: new Date(oldMasterStart.getTime() + 1),
        recurrenceRule: formatRecurrenceRule(unboundedRule),
      },
      oldMasterStart,
      new Date(splitDate.getTime() - 1),
    );
    newRule = { ...oldRule, count: Math.max(oldRule.count - occurrencesBefore.length, 0) };
  }

  return { oldRuleUpdated, newRule };
}
