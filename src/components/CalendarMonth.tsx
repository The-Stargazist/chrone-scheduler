"use client";

import {
  buildMonthGrid,
  groupEventsByDayKey,
  isSameDay,
  MONTH_NAMES,
  WEEKDAY_LABELS,
} from "@/lib/calendarUtils";
import { EVENT_CATEGORY_STYLES } from "@/lib/eventStyles";
import type { SerializedEvent } from "@/lib/types";

const MAX_DOTS = 4;

export function CalendarMonth({
  monthDate,
  events,
  onSelectDay,
  onNavigate,
  onToday,
}: {
  monthDate: Date;
  events: SerializedEvent[];
  onSelectDay: (date: Date) => void;
  onNavigate: (direction: -1 | 1) => void;
  onToday: () => void;
}) {
  const year = monthDate.getFullYear();
  const month = monthDate.getMonth();
  const weeks = buildMonthGrid(year, month);
  const eventsByDay = groupEventsByDayKey(events);
  const today = new Date();

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <h2 className="font-display text-lg text-foreground">
          {MONTH_NAMES[month]} <span className="text-muted">{year}</span>
        </h2>
        <div className="flex gap-2">
          <button
            onClick={onToday}
            className="rounded border border-white/10 px-3 py-1.5 text-xs text-muted hover:border-neon-cyan/50 hover:text-neon-cyan"
          >
            Today
          </button>
          <button
            onClick={() => onNavigate(-1)}
            aria-label="Previous month"
            className="rounded border border-white/10 px-3 py-1.5 text-xs text-muted hover:border-neon-cyan/50 hover:text-neon-cyan"
          >
            &larr;
          </button>
          <button
            onClick={() => onNavigate(1)}
            aria-label="Next month"
            className="rounded border border-white/10 px-3 py-1.5 text-xs text-muted hover:border-neon-cyan/50 hover:text-neon-cyan"
          >
            &rarr;
          </button>
        </div>
      </div>

      <div className="grid grid-cols-7 gap-1.5">
        {WEEKDAY_LABELS.map((label) => (
          <div
            key={label}
            className="pb-1 text-center text-xs uppercase tracking-widest text-muted"
          >
            {label}
          </div>
        ))}

        {weeks.flat().map((cell) => {
          const dayEvents = eventsByDay.get(cell.dayKey) ?? [];
          const categories = Array.from(new Set(dayEvents.map((e) => e.category)));
          const isToday = isSameDay(cell.date, today);

          return (
            <button
              key={cell.dayKey}
              onClick={() => onSelectDay(cell.date)}
              className={`flex aspect-square flex-col items-start gap-1 rounded-md border p-1.5 text-left transition outline outline-1 outline-transparent hover:outline-neon-cyan/60 sm:p-2 ${
                cell.inCurrentMonth
                  ? "border-white/10 bg-surface hover:border-neon-cyan/40"
                  : "border-white/5 bg-transparent opacity-40 hover:opacity-70"
              } ${isToday ? "border-neon-cyan/70 shadow-[0_0_10px_-4px_var(--neon-cyan)]" : ""}`}
            >
              <span
                className={`font-display text-xs sm:text-sm ${
                  isToday ? "text-neon-cyan" : "text-foreground"
                }`}
              >
                {cell.date.getDate()}
              </span>
              <div className="flex flex-wrap items-center gap-1">
                {categories.slice(0, MAX_DOTS).map((category) => (
                  <span
                    key={category}
                    className={`h-1.5 w-1.5 rounded-full ${EVENT_CATEGORY_STYLES[category].dot}`}
                  />
                ))}
                {categories.length > MAX_DOTS && (
                  <span className="text-[10px] text-muted">
                    +{categories.length - MAX_DOTS}
                  </span>
                )}
              </div>
              {dayEvents.length > 0 && (
                <span className="mt-auto text-[10px] text-muted">
                  {dayEvents.length} event{dayEvents.length === 1 ? "" : "s"}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
