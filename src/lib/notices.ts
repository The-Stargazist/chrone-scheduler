import { daysUntilDue } from "./noticeStyles";
import type { SerializedNotice } from "./types";

export type NoticeTab = "current" | "past" | "completed";

/**
 * "Current": open, undated or not yet due. "Past": open but overdue —
 * moves here on its own once dueDate passes, no manual action needed.
 * "Completed": status=completed regardless of dueDate.
 */
export function classifyNoticeTab(notice: SerializedNotice, now: Date = new Date()): NoticeTab {
  if (notice.status === "completed") return "completed";
  if (notice.dueDate && daysUntilDue(notice.dueDate, now) < 0) return "past";
  return "current";
}

export function formatDueLabel(dueDate: string | null, now: Date = new Date()): string {
  if (!dueDate) return "No due date";
  const days = daysUntilDue(dueDate, now);
  if (days === 0) return "Due today";
  if (days === 1) return "Due tomorrow";
  if (days === -1) return "Overdue by 1 day";
  if (days < 0) return `Overdue by ${-days} days`;
  return `Due in ${days} days`;
}

export function formatCompletedLabel(completedAt: string | null): string {
  if (!completedAt) return "Completed";
  const date = new Date(completedAt);
  return `Completed ${date.toLocaleDateString(undefined, { month: "short", day: "numeric" })}`;
}

/** ISO datetime string -> YYYY-MM-DD, for populating a <input type="date"> value. */
export function toDateInputValue(dueDate: string | null): string {
  if (!dueDate) return "";
  const d = new Date(dueDate);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
