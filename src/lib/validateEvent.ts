import { EVENT_CATEGORIES } from "./eventStyles";
import { parseRecurrenceRule } from "./recurrence";
import type { EventInput } from "./types";

export function validateEventInput(body: unknown): EventInput | string {
  if (typeof body !== "object" || body === null) return "Invalid request body";
  const {
    title,
    category,
    startTime,
    endTime,
    recurrenceRule,
    recurrenceParentId,
    exceptionDate,
    isCancelled,
  } = body as Record<string, unknown>;

  if (typeof title !== "string" || title.trim().length === 0) {
    return "Title is required";
  }
  if (typeof category !== "string" || !EVENT_CATEGORIES.includes(category as never)) {
    return `Category must be one of: ${EVENT_CATEGORIES.join(", ")}`;
  }
  if (typeof startTime !== "string" || Number.isNaN(Date.parse(startTime))) {
    return "startTime must be a valid date string";
  }
  if (typeof endTime !== "string" || Number.isNaN(Date.parse(endTime))) {
    return "endTime must be a valid date string";
  }
  if (new Date(endTime).getTime() <= new Date(startTime).getTime()) {
    return "endTime must be after startTime";
  }
  if (recurrenceRule != null) {
    if (typeof recurrenceRule !== "string" || !parseRecurrenceRule(recurrenceRule)) {
      return "recurrenceRule is not a valid recurrence string";
    }
  }
  if (recurrenceParentId != null && typeof recurrenceParentId !== "string") {
    return "recurrenceParentId must be a string";
  }
  if (exceptionDate != null && (typeof exceptionDate !== "string" || Number.isNaN(Date.parse(exceptionDate)))) {
    return "exceptionDate must be a valid date string";
  }

  return {
    title: title.trim(),
    category: category as EventInput["category"],
    startTime,
    endTime,
    ...(recurrenceRule != null ? { recurrenceRule: recurrenceRule as string } : {}),
    ...(recurrenceParentId != null ? { recurrenceParentId: recurrenceParentId as string } : {}),
    ...(exceptionDate != null ? { exceptionDate: exceptionDate as string } : {}),
    ...(typeof isCancelled === "boolean" ? { isCancelled } : {}),
  };
}
