import type { NoticeInput } from "./types";

export function validateNoticeInput(body: unknown): NoticeInput | string {
  if (typeof body !== "object" || body === null) return "Invalid request body";
  const { title, dueDate } = body as Record<string, unknown>;

  if (typeof title !== "string" || title.trim().length === 0) {
    return "Title is required";
  }
  if (dueDate != null && (typeof dueDate !== "string" || Number.isNaN(Date.parse(dueDate)))) {
    return "dueDate must be a valid date string";
  }

  return {
    title: title.trim(),
    ...(dueDate != null ? { dueDate: dueDate as string } : {}),
  };
}
