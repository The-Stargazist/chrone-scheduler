"use client";

import { useEffect, useRef, useState } from "react";
import {
  DAY_HEIGHT_PX,
  HOUR_HEIGHT_PX,
  isSameDay,
  layoutDayEvents,
  offsetPxToMinutes,
  timeToOffsetPx,
} from "@/lib/calendarUtils";
import { EVENT_CATEGORY_LABELS, EVENT_CATEGORY_STYLES } from "@/lib/eventStyles";
import { formatTime } from "@/lib/dateUtils";
import type { SerializedEvent } from "@/lib/types";

const GUTTER_PX = 56;
const MIN_BLOCK_HEIGHT_PX = 22;

function formatHourLabel(hour: number): string {
  return `${String(hour).padStart(2, "0")}:00`;
}

function blockHeight(event: SerializedEvent): number {
  const minutes =
    (new Date(event.endTime).getTime() - new Date(event.startTime).getTime()) / 60000;
  return Math.max(minutes * (HOUR_HEIGHT_PX / 60), MIN_BLOCK_HEIGHT_PX);
}

type DragState = {
  id: string;
  startClientY: number;
  originalTopPx: number;
  durationMs: number;
  currentTopPx: number;
  isDragging: boolean;
};

export function DayTimeline({
  date,
  events,
  onEdit,
  onDelete,
  onReschedule,
}: {
  date: Date;
  events: SerializedEvent[];
  onEdit: (event: SerializedEvent) => void;
  onDelete: (event: SerializedEvent) => void;
  onReschedule: (event: SerializedEvent, newStart: Date, newEnd: Date) => void;
}) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const isToday = isSameDay(date, new Date());
  const layout = layoutDayEvents(events);

  const [drag, setDrag] = useState<DragState | null>(null);
  const dragRef = useRef<DragState | null>(null);
  useEffect(() => {
    dragRef.current = drag;
  }, [drag]);

  useEffect(() => {
    const target = isToday ? new Date() : new Date(date.setHours(8, 0, 0, 0));
    const offset = timeToOffsetPx(target);
    scrollRef.current?.scrollTo({ top: Math.max(offset - 120, 0) });
    // Only run once when the viewed day changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [date.toDateString()]);

  useEffect(() => {
    if (!drag) return;

    function handleMove(e: PointerEvent) {
      const d = dragRef.current;
      if (!d) return;
      const event = events.find((ev) => ev.id === d.id);
      if (!event) return;
      const height = blockHeight(event);
      const deltaY = e.clientY - d.startClientY;
      const rawTop = d.originalTopPx + deltaY;
      const clampedTop = Math.max(0, Math.min(DAY_HEIGHT_PX - height, rawTop));
      const isDragging = d.isDragging || Math.abs(deltaY) > 4;
      setDrag({ ...d, currentTopPx: clampedTop, isDragging });
    }

    function handleUp() {
      const d = dragRef.current;
      setDrag(null);
      if (!d) return;
      const event = events.find((ev) => ev.id === d.id);
      if (!event) return;

      if (!d.isDragging) {
        onEdit(event);
        return;
      }

      const snappedMinutes = offsetPxToMinutes(d.currentTopPx);
      const newStart = new Date(date);
      newStart.setHours(0, snappedMinutes, 0, 0);
      const newEnd = new Date(newStart.getTime() + d.durationMs);
      onReschedule(event, newStart, newEnd);
    }

    window.addEventListener("pointermove", handleMove);
    window.addEventListener("pointerup", handleUp);
    return () => {
      window.removeEventListener("pointermove", handleMove);
      window.removeEventListener("pointerup", handleUp);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [drag?.id]);

  return (
    <div
      ref={scrollRef}
      className="relative max-h-[70vh] overflow-y-auto rounded-md border border-white/10 bg-surface"
    >
      <div className="relative" style={{ height: DAY_HEIGHT_PX }}>
        {Array.from({ length: 24 }).map((_, hour) => (
          <div
            key={hour}
            className="absolute left-0 right-0 flex items-start border-t border-white/5"
            style={{ top: hour * HOUR_HEIGHT_PX }}
          >
            <span
              className="shrink-0 -translate-y-2 pl-2 text-[10px] text-muted"
              style={{ width: GUTTER_PX }}
            >
              {formatHourLabel(hour)}
            </span>
          </div>
        ))}

        {isToday && (
          <div
            className="absolute right-0 z-10 border-t border-neon-alert"
            style={{ top: timeToOffsetPx(new Date()), left: GUTTER_PX }}
          >
            <span className="absolute -top-1.5 -left-1.5 h-3 w-3 rounded-full bg-neon-alert shadow-[0_0_8px_1px_var(--neon-alert)]" />
          </div>
        )}

        {layout.map(({ event, column, columnCount }) => {
          const style = EVENT_CATEGORY_STYLES[event.category];
          const isBeingDragged = drag?.id === event.id && drag.isDragging;
          const top = isBeingDragged ? drag.currentTopPx : timeToOffsetPx(new Date(event.startTime));
          const height = blockHeight(event);
          const widthPct = 100 / columnCount;

          const displayStart = isBeingDragged
            ? (() => {
                const d = new Date(date);
                d.setHours(0, offsetPxToMinutes(drag.currentTopPx), 0, 0);
                return d;
              })()
            : new Date(event.startTime);
          const displayEnd = new Date(displayStart.getTime() + (new Date(event.endTime).getTime() - new Date(event.startTime).getTime()));

          return (
            <div
              key={event.id}
              onPointerDown={(e) => {
                if ((e.target as HTMLElement).closest("[data-block-action]")) return;
                setDrag({
                  id: event.id,
                  startClientY: e.clientY,
                  originalTopPx: timeToOffsetPx(new Date(event.startTime)),
                  durationMs:
                    new Date(event.endTime).getTime() - new Date(event.startTime).getTime(),
                  currentTopPx: timeToOffsetPx(new Date(event.startTime)),
                  isDragging: false,
                });
              }}
              className={`group absolute touch-none select-none overflow-hidden rounded border px-2 py-1 transition-colors ${style.border} ${style.bg} ${
                isBeingDragged
                  ? `z-20 cursor-grabbing ${style.glow}`
                  : `z-0 cursor-grab ${style.hoverGlow}`
              }`}
              style={{
                top,
                height,
                left: `calc(${GUTTER_PX}px + ${column * widthPct}%)`,
                width: `calc((100% - ${GUTTER_PX}px) * ${widthPct / 100} - 4px)`,
              }}
            >
              <div className="flex items-start justify-between gap-1">
                <p className={`truncate text-xs font-medium ${style.text}`}>
                  {event.title}
                </p>
                <button
                  data-block-action
                  onClick={(e) => {
                    e.stopPropagation();
                    onDelete(event);
                  }}
                  className="shrink-0 rounded px-1 text-[10px] text-muted opacity-0 transition hover:text-neon-alert group-hover:opacity-100"
                >
                  &times;
                </button>
              </div>
              <p className="truncate text-[10px] text-muted">
                {formatTime(displayStart.toISOString())}&ndash;{formatTime(displayEnd.toISOString())} ·{" "}
                {EVENT_CATEGORY_LABELS[event.category]}
              </p>
            </div>
          );
        })}
      </div>
    </div>
  );
}
