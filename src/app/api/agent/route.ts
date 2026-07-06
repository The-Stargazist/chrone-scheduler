import { NextRequest, NextResponse } from "next/server";
import { APIError } from "groq-sdk";
import { groqChatWithToolsRetry } from "@/lib/groq";
import { prisma } from "@/lib/prisma";
import { EVENT_CATEGORIES } from "@/lib/eventStyles";
import { findMatchingEvents } from "@/lib/eventMatching";
import { findMatchingNotices } from "@/lib/noticeMatching";
import {
  detectRecurrencePhrase,
  expandRecurringEvents,
  formatRecurrenceRule,
  snapToNextByDay,
  stripRecurrencePhrasing,
  WEEKDAY_NAMES,
} from "@/lib/recurrence";
import type { EventCategory, SerializedEvent, SerializedNotice } from "@/lib/types";

/**
 * Same "don't trust the model's date arithmetic" pattern used elsewhere in
 * this file: a bare weekday name ("due friday") is unambiguous, but the
 * model has been observed landing on the wrong calendar day for it (e.g.
 * resolving "friday" to Saturday). When the text names "today", "tomorrow",
 * or a weekday, compute the due date ourselves instead of trusting the
 * model's output.
 */
function resolveWeekdayDueDate(text: string, now: Date): string | null {
  const lower = text.toLowerCase();
  if (/\btoday\b/.test(lower)) return localWallClock(now).slice(0, 10);
  if (/\btomorrow\b/.test(lower)) {
    const t = new Date(now);
    t.setDate(t.getDate() + 1);
    return localWallClock(t).slice(0, 10);
  }
  for (let i = 0; i < WEEKDAY_NAMES.length; i++) {
    if (new RegExp(`\\b${WEEKDAY_NAMES[i]}\\b`).test(lower)) {
      return localWallClock(snapToNextByDay(now, [i])).slice(0, 10);
    }
  }
  return null;
}

function localWallClock(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return (
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}` +
    `T${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
  );
}

const DAY_WORD_PATTERN =
  /\b(today|tonight|tomorrow|mon(day)?|tue(sday)?|wed(nesday)?|thu(rsday)?|fri(day)?|sat(urday)?|sun(day)?|next|in\s+\d+\s+(day|days|week|weeks)|jan(uary)?|feb(ruary)?|mar(ch)?|apr(il)?|may|jun(e)?|jul(y)?|aug(ust)?|sep(t|tember)?|oct(ober)?|nov(ember)?|dec(ember)?|\d{1,2}(st|nd|rd|th)\b)\b/i;

/**
 * Local models are unreliable at inferring "no date mentioned = today" for
 * bare-time phrasing ("move gym to 7") — they sometimes drift to a
 * different day. When the user's text names no other day, force the
 * model's guessed date back to today, keeping only its time-of-day guess.
 */
function forceSameDayIfUnspecified(wallClockStr: string, referenceNow: Date, userText: string): string {
  if (DAY_WORD_PATTERN.test(userText)) return wallClockStr;
  const parsed = new Date(wallClockStr);
  if (Number.isNaN(parsed.getTime())) return wallClockStr;
  const combined = new Date(referenceNow);
  combined.setHours(parsed.getHours(), parsed.getMinutes(), parsed.getSeconds(), 0);
  return localWallClock(combined);
}

type AgentArgs = {
  action: "create" | "update" | "delete" | "add-notice" | "complete-notice" | "clarify";
  title?: string;
  category?: string;
  startTime?: string;
  endTime?: string;
  dueDate?: string;
  message?: string;
};

function isValidAgentAction(args: Record<string, unknown>): args is AgentArgs {
  if (typeof args.action !== "string") return false;
  if (
    !["create", "update", "delete", "add-notice", "complete-notice", "clarify"].includes(
      args.action,
    )
  ) {
    return false;
  }

  if (args.action === "create") {
    return (
      typeof args.title === "string" &&
      typeof args.category === "string" &&
      EVENT_CATEGORIES.includes(args.category as EventCategory) &&
      typeof args.startTime === "string" &&
      typeof args.endTime === "string"
    );
  }
  if (args.action === "update" || args.action === "delete" || args.action === "complete-notice") {
    return typeof args.title === "string" && args.title.trim().length > 0;
  }
  if (args.action === "add-notice") {
    return typeof args.title === "string" && args.title.trim().length > 0;
  }
  return true; // clarify — message is optional
}

function serialize(e: Awaited<ReturnType<typeof prisma.event.findMany>>[number]): SerializedEvent {
  return {
    ...e,
    startTime: e.startTime.toISOString(),
    endTime: e.endTime.toISOString(),
    createdAt: e.createdAt.toISOString(),
    updatedAt: e.updatedAt.toISOString(),
    exceptionDate: e.exceptionDate ? e.exceptionDate.toISOString() : null,
  };
}

export async function POST(req: NextRequest) {
  const body = await req.json();
  const text = typeof body?.text === "string" ? body.text.trim() : "";
  if (!text) {
    return NextResponse.json({ error: "text is required" }, { status: 400 });
  }

  const now = new Date();

  const requestParams = {
    system: `You are a scheduling assistant. Classify the user's chat message into an action and extract the relevant fields, then call manage_event.

The current local date and time is ${localWallClock(now)} (${now.toLocaleDateString(undefined, { weekday: "long" })}). Resolve relative dates/times ("tomorrow", "in an hour") against this reference.

Time resolution rules:
- Unless the user names a different day ("tomorrow", "next Monday", "on Friday"), always use TODAY'S date — never drift to a different day.
- If only a bare hour is given with no am/pm ("to 7", "at 3"), assume PM for hours 1-8 and AM for hours 9-12, since that matches typical daily-schedule usage (e.g. "move gym to 7" means 7pm).
- Double-check your final startTime/endTime date matches the rule above before answering.
- Ignore any recurrence phrasing ("every day", "every Monday", "for the next 30 days") when computing startTime/endTime — just resolve the first occurrence's date/time normally. Recurrence is handled separately.

Actions:
- "create": the user wants to add a new event. This includes messages that describe a recurring schedule ("every day", "every Monday", "every other day", "for the next 30 days") with NO existing event referenced by name to search for — recurrence phrasing describes the NEW event's pattern, it is not a search filter. Set title (concise, don't echo raw input — and don't include recurrence words like "every day" in it), category, startTime, endTime (required). Category is one of: fitness, work, social, personal, errand, other. Defaults if duration unstated: fitness = 1 hour, everything else = 30 minutes. Example: "every Monday yoga at 7am" -> action="create", title="Yoga", category="fitness", startTime=<next Monday 7am>, endTime=<next Monday 8am>.
- "update": the user wants to change an EXISTING event (reschedule, rename, recategorize) — only when they're clearly referring back to something already on the calendar (e.g. "move gym to 7", "reschedule my standup"). Set title to a short phrase identifying WHICH existing event they mean — not a new title. Only set startTime/endTime if they mention a new time (full local wall-clock, format YYYY-MM-DDTHH:mm:ss). Only set category if they mention a new category.
- "delete": the user wants to cancel/remove an existing event. Set title to a phrase identifying which event. If the message mentions a day for that event (e.g. "tomorrow's meeting"), also set startTime to that day (any time-of-day is fine — it's only used to help find the right event, not to change it).
- "add-notice": the user wants to add a short reminder/notice to the noticeboard — NOT a calendar event. This is a short title plus an optional due date, nothing more (no time-of-day, no category). Trigger words: "notice", "reminder", "add to noticeboard", or a short todo-like phrase ("jane street puzzle due friday", "brainteaser due this week"). Set title (concise, strip the word "notice"/"reminder" and any "due ..." phrasing out of it) and, if a due date is mentioned, dueDate (format YYYY-MM-DD, date only, no time). Leave dueDate unset for undated reminders.
- "complete-notice": the user says an existing notice/reminder is done ("mark the jane street puzzle done", "I finished the brainteaser challenge", "complete the library card notice"). Set title to a phrase identifying which notice.
- "clarify": the message is not a scheduling request, or you cannot classify it. Set message to a short reply explaining what you can help with.

A message is about a notice (add-notice/complete-notice) when it explicitly says "notice"/"reminder", or is a short todo/deadline phrase with no specific time-of-day (puzzles, challenges, assignments, paperwork). It's a calendar event (create/update/delete) when it has a specific time-of-day or is clearly schedule-shaped ("gym at 6pm", "meeting tomorrow").

Always call manage_event — never respond with plain text.`,
    userText: text,
    tool: {
      name: "manage_event",
      description: "Classify a scheduling chat message into an action and extract its fields.",
      parameters: {
        type: "object",
        properties: {
          action: {
            type: "string",
            enum: ["create", "update", "delete", "add-notice", "complete-notice", "clarify"],
            description: "The kind of action the user wants to perform.",
          },
          title: {
            type: "string",
            description:
              "For create/add-notice: the new event/notice's title. For update/delete/complete-notice: a short phrase identifying the existing event/notice.",
          },
          category: {
            type: "string",
            enum: EVENT_CATEGORIES,
            description: "Category — required for create, optional for update.",
          },
          startTime: {
            type: "string",
            description: "Local wall-clock start time, format YYYY-MM-DDTHH:mm:ss.",
          },
          endTime: {
            type: "string",
            description: "Local wall-clock end time, format YYYY-MM-DDTHH:mm:ss.",
          },
          dueDate: {
            type: "string",
            description: "Only for action=add-notice: due date, format YYYY-MM-DD, date only. Omit if undated.",
          },
          message: {
            type: "string",
            description: "Only for action=clarify: a short reply to show the user.",
          },
        },
        required: ["action"],
      },
    },
  };

  let toolCall;
  try {
    toolCall = await groqChatWithToolsRetry(requestParams, (call) =>
      isValidAgentAction(call.function.arguments),
    );
  } catch (err) {
    const isQuota = err instanceof APIError && err.status === 429;
    return NextResponse.json(
      {
        type: "message",
        text: isQuota
          ? "Hit the Groq free-tier rate limit — wait a moment and try again."
          : "Could not reach the Groq API. Check that GROQ_API_KEY is set.",
        detail: err instanceof Error ? err.message : String(err),
      },
      { status: 502 },
    );
  }

  if (!toolCall || !isValidAgentAction(toolCall.function.arguments)) {
    return NextResponse.json({
      type: "message",
      text: 'Sorry, I couldn\'t understand that. Try something like "gym at 6pm" or "cancel tomorrow\'s meeting".',
    });
  }

  const args = toolCall.function.arguments;

  if (args.action === "clarify") {
    return NextResponse.json({
      type: "message",
      text: args.message || "Could you rephrase that?",
    });
  }

  if (args.action === "add-notice") {
    if (args.dueDate && Number.isNaN(Date.parse(args.dueDate))) {
      return NextResponse.json({
        type: "message",
        text: "I couldn't figure out a valid due date for that notice.",
      });
    }
    const dueDate = resolveWeekdayDueDate(text, now) ?? args.dueDate;
    return NextResponse.json({
      type: "add-notice",
      input: {
        title: args.title,
        ...(dueDate ? { dueDate } : {}),
      },
    });
  }

  if (args.action === "complete-notice") {
    const openNotices: SerializedNotice[] = (
      await prisma.notice.findMany({ where: { status: "open" } })
    ).map((n) => ({
      ...n,
      dueDate: n.dueDate ? n.dueDate.toISOString() : null,
      completedAt: n.completedAt ? n.completedAt.toISOString() : null,
      createdAt: n.createdAt.toISOString(),
      updatedAt: n.updatedAt.toISOString(),
    }));

    const noticeCandidates = findMatchingNotices(args.title!, openNotices);
    if (noticeCandidates.length === 0) {
      return NextResponse.json({
        type: "message",
        text: `I couldn't find an open notice matching "${args.title}".`,
      });
    }
    const isNoticeAmbiguous =
      noticeCandidates.length > 1 && noticeCandidates[0].score - noticeCandidates[1].score < 0.2;
    if (isNoticeAmbiguous) {
      return NextResponse.json({
        type: "message",
        text: `That could match a few notices — could you be more specific? (${noticeCandidates
          .slice(0, 3)
          .map((c) => `"${c.notice.title}"`)
          .join(", ")})`,
      });
    }

    return NextResponse.json({
      type: "complete-notice",
      noticeId: noticeCandidates[0].notice.id,
      matchedTitle: noticeCandidates[0].notice.title,
    });
  }

  if (args.action === "create") {
    let start = new Date(forceSameDayIfUnspecified(args.startTime!, now, text));
    let end = new Date(forceSameDayIfUnspecified(args.endTime!, now, text));
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
      return NextResponse.json({
        type: "message",
        text: "I couldn't figure out a valid date/time for that.",
      });
    }

    const recurrenceRule = detectRecurrencePhrase(text);

    if (recurrenceRule) {
      // The model reliably confuses "the series repeats for N days/weeks"
      // with "this single occurrence lasts N days/weeks" — e.g. "gym from
      // 5 to 7 for the next 3 days" came back with endTime three days
      // later instead of two hours later. A single occurrence of a
      // recurring series should never span more than a day: re-anchor
      // end's time-of-day onto start's own date (rolling to the next day
      // only if that would put end at or before start, for rare overnight
      // spans like "11pm to 1am").
      const endTimeOfDay = end;
      const anchored = new Date(start);
      anchored.setHours(endTimeOfDay.getHours(), endTimeOfDay.getMinutes(), endTimeOfDay.getSeconds(), 0);
      end = anchored.getTime() <= start.getTime() ? new Date(anchored.getTime() + 24 * 3600 * 1000) : anchored;
    }

    // "Every Monday" style rules need the anchor date to actually fall on
    // one of the named weekdays — the model is unreliable at that specific
    // arithmetic, so correct it deterministically.
    if (recurrenceRule?.byDay?.length) {
      const durationMs = end.getTime() - start.getTime();
      start = snapToNextByDay(start, recurrenceRule.byDay);
      end = new Date(start.getTime() + durationMs);
    }

    // The model is told not to put recurrence phrasing in the title but
    // doesn't reliably comply — strip it deterministically when present.
    const title = recurrenceRule ? stripRecurrencePhrasing(args.title!) : args.title;

    return NextResponse.json({
      type: "create",
      input: {
        title,
        category: args.category,
        startTime: start.toISOString(),
        endTime: end.toISOString(),
        ...(recurrenceRule ? { recurrenceRule: formatRecurrenceRule(recurrenceRule) } : {}),
      },
    });
  }

  // update or delete: fuzzy-match against existing events AND their
  // materialized future occurrences (so "cancel tomorrow's standup" can
  // find a not-yet-materialized instance of a daily series).
  const rawEvents = await prisma.event.findMany({ where: { isCancelled: false } });
  const serialized = rawEvents.map(serialize);

  const correctedStartTime = args.startTime
    ? forceSameDayIfUnspecified(args.startTime, now, text)
    : undefined;
  const correctedEndTime = args.endTime
    ? forceSameDayIfUnspecified(args.endTime, now, text)
    : undefined;
  const anchorDate = correctedStartTime ? new Date(correctedStartTime) : null;

  const searchRangeStart = new Date(now.getTime() - 7 * 24 * 3600 * 1000);
  const searchRangeEnd = new Date((anchorDate ?? now).getTime() + 90 * 24 * 3600 * 1000);
  const expanded = expandRecurringEvents(serialized, searchRangeStart, searchRangeEnd);

  const candidates = findMatchingEvents(args.title!, expanded, {
    category: (args.category as EventCategory) ?? null,
    anchorDate,
  });

  if (candidates.length === 0) {
    return NextResponse.json({
      type: "message",
      text: `I couldn't find an event matching "${args.title}".`,
    });
  }

  const newFields =
    args.action === "update"
      ? {
          ...(args.category ? { category: args.category } : {}),
          ...(correctedStartTime ? { startTime: new Date(correctedStartTime).toISOString() } : {}),
          ...(correctedEndTime ? { endTime: new Date(correctedEndTime).toISOString() } : {}),
        }
      : {};

  const isAmbiguous =
    candidates.length > 1 && candidates[0].score - candidates[1].score < 0.2;

  if (isAmbiguous) {
    return NextResponse.json({
      type: "disambiguate",
      action: args.action,
      newFields,
      candidates: candidates.slice(0, 4).map((c) => ({
        id: c.event.id,
        title: c.event.title,
        category: c.event.category,
        startTime: c.event.startTime,
        endTime: c.event.endTime,
        recurrenceRule: c.event.recurrenceRule,
        recurrenceParentId: c.event.recurrenceParentId,
      })),
    });
  }

  const matched = candidates[0].event;
  const isRecurring = Boolean(matched.recurrenceRule || matched.recurrenceParentId);

  if (isRecurring) {
    const masterId = matched.recurrenceRule ? matched.id : matched.recurrenceParentId!;
    return NextResponse.json({
      type: "recurrence-scope",
      action: args.action,
      newFields,
      target: {
        id: matched.id,
        masterId,
        isMasterRow: matched.id === masterId,
        occurrenceStart: matched.startTime,
        occurrenceEnd: matched.endTime,
        title: matched.title,
        category: matched.category,
      },
    });
  }

  return NextResponse.json({
    type: args.action,
    eventId: matched.id,
    matchedTitle: matched.title,
    newFields,
  });
}
