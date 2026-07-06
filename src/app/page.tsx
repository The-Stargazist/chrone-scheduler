"use client";

import { useEffect, useMemo, useState } from "react";
import { CalendarMonth } from "@/components/CalendarMonth";
import { ChatDock } from "@/components/ChatDock";
import { ClashModal } from "@/components/ClashModal";
import { ContestsPanel } from "@/components/ContestsPanel";
import { DayTimeline } from "@/components/DayTimeline";
import { EventForm } from "@/components/EventForm";
import { Modal } from "@/components/Modal";
import { Noticeboard } from "@/components/Noticeboard";
import { dayKey, getMonthGridRange } from "@/lib/calendarUtils";
import {
  formatConfirmation,
  nextMessageId,
  type ChatMessage,
  type RecurrenceScope,
  type RecurrenceScopeTarget,
} from "@/lib/chat";
import {
  expandRecurringEvents,
  formatRecurrenceRule,
  isVirtualInstanceId,
  parseRecurrenceRule,
  splitRuleAtDate,
} from "@/lib/recurrence";
import type {
  ClashResolutionType,
  ClashSuggestions,
  EventInput,
  SerializedContest,
  SerializedEvent,
  SerializedNotice,
} from "@/lib/types";

type View = { mode: "month"; monthDate: Date } | { mode: "day"; date: Date };

type ModalState =
  | { mode: "closed" }
  | { mode: "create"; initial?: EventInput }
  | { mode: "edit"; event: SerializedEvent };

type ClashState = {
  input: EventInput;
  excludeId?: string;
  conflicts: SerializedEvent[];
  suggestions: ClashSuggestions;
} | null;

function dayLongLabel(date: Date): string {
  return date.toLocaleDateString(undefined, {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  });
}

export default function Home() {
  const [events, setEvents] = useState<SerializedEvent[]>([]);
  const [notices, setNotices] = useState<SerializedNotice[]>([]);
  const [contests, setContests] = useState<SerializedContest[]>([]);
  const [contestsRefreshing, setContestsRefreshing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [view, setView] = useState<View>({ mode: "month", monthDate: new Date() });
  const [modal, setModal] = useState<ModalState>({ mode: "closed" });
  const [clash, setClash] = useState<ClashState>(null);
  const [error, setError] = useState<string | null>(null);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [agentLoading, setAgentLoading] = useState(false);

  async function loadEvents() {
    const res = await fetch("/api/events");
    const data = await res.json();
    setEvents(data.events ?? []);
    setLoading(false);
  }

  async function loadNotices() {
    const res = await fetch("/api/notices");
    const data = await res.json();
    setNotices(data.notices ?? []);
  }

  async function loadContests(forceRefresh = false) {
    const res = await fetch(`/api/contests${forceRefresh ? "?refresh=1" : ""}`);
    const data = await res.json();
    setContests(data.contests ?? []);
  }

  async function handleRefreshContests() {
    setContestsRefreshing(true);
    try {
      await loadContests(true);
    } finally {
      setContestsRefreshing(false);
    }
  }

  async function handleToggleNoticeComplete(id: string, status: "open" | "completed") {
    await fetch(`/api/notices/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    await loadNotices();
  }

  async function handleDeleteNotice(id: string) {
    await fetch(`/api/notices/${id}`, { method: "DELETE" });
    await loadNotices();
  }

  async function handleEditNotice(id: string, fields: { title: string; dueDate: string | null }) {
    await fetch(`/api/notices/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(fields),
    });
    await loadNotices();
  }

  useEffect(() => {
    loadEvents();
    loadNotices();
    loadContests();
  }, []);

  const monthEvents = useMemo(() => {
    if (view.mode !== "month") return [];
    const { start, end } = getMonthGridRange(view.monthDate.getFullYear(), view.monthDate.getMonth());
    return expandRecurringEvents(events, start, end);
  }, [events, view]);

  const dayEvents = useMemo(() => {
    if (view.mode !== "day") return [];
    const dayStart = new Date(view.date);
    dayStart.setHours(0, 0, 0, 0);
    const dayEnd = new Date(view.date);
    dayEnd.setHours(23, 59, 59, 999);
    const expanded = expandRecurringEvents(events, dayStart, dayEnd);
    const key = dayKey(view.date);
    return expanded.filter((e) => dayKey(new Date(e.startTime)) === key);
  }, [events, view]);

  function pushChatMessage(message: Omit<ChatMessage, "id">) {
    setChatMessages((msgs) => [...msgs, { ...message, id: nextMessageId() }]);
  }

  // Form (manual add/edit) clash flow — resolved via the ClashModal.
  async function submitEvent(
    input: EventInput,
    excludeId: string | undefined,
    resolution?: ClashResolutionType,
  ) {
    const url = excludeId ? `/api/events/${excludeId}` : "/api/events";
    const method = excludeId ? "PATCH" : "POST";
    const res = await fetch(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...input, resolution }),
    });

    if (res.status === 409) {
      const data = await res.json();
      setClash({
        input,
        excludeId,
        conflicts: data.conflicts,
        suggestions: data.suggestions,
      });
      return;
    }

    if (!res.ok) {
      const data = await res.json();
      setError(data.error ?? "Failed to save event");
      return;
    }

    setError(null);
    setClash(null);
    setModal({ mode: "closed" });
    await loadEvents();
  }

  async function handleCreate(input: EventInput) {
    await submitEvent(input, undefined);
  }

  // Manual edit via the form modal. Editing a virtual (not-yet-materialized)
  // occurrence detaches it into a real exception row instead of PATCHing a
  // synthetic id — always scoped to "just this instance" for direct UI
  // edits (the this/future/all prompt is a chat-specific affordance).
  async function handleUpdate(event: SerializedEvent, input: EventInput) {
    if (isVirtualInstanceId(event.id)) {
      await submitEvent(
        {
          ...input,
          recurrenceParentId: event.recurrenceParentId!,
          exceptionDate: event.startTime,
        },
        undefined,
      );
      return;
    }
    await submitEvent(input, event.id);
  }

  async function handleResolve(resolution: ClashResolutionType) {
    if (!clash) return;
    await submitEvent(clash.input, clash.excludeId, resolution);
  }

  async function handleDelete(event: SerializedEvent) {
    const isSeries = Boolean(event.recurrenceRule);
    const confirmText = isSeries
      ? `Delete the entire recurring series "${event.title}"?`
      : `Delete "${event.title}"?`;
    if (!confirm(confirmText)) return;

    if (isVirtualInstanceId(event.id)) {
      await fetch("/api/events", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: event.title,
          category: event.category,
          startTime: event.startTime,
          endTime: event.endTime,
          recurrenceParentId: event.recurrenceParentId,
          exceptionDate: event.startTime,
          isCancelled: true,
          resolution: "keep",
        }),
      });
      await loadEvents();
      return;
    }

    await fetch(`/api/events/${event.id}`, { method: "DELETE" });
    await loadEvents();
  }

  // Drag-and-drop + chat-agent clash flow — resolved via the chat dock,
  // reusing the same POST/PATCH endpoints (and server-side clash logic)
  // as the form flow above.
  async function submitViaChat(
    url: string,
    method: "POST" | "PATCH",
    input: EventInput,
    excludeId: string | undefined,
    clashIntroText: string,
    resolution?: ClashResolutionType,
  ): Promise<boolean> {
    const res = await fetch(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...input, resolution }),
    });

    if (res.status === 409) {
      const data = await res.json();
      pushChatMessage({
        role: "agent",
        text: clashIntroText,
        clashPrompt: {
          input,
          excludeId,
          conflicts: data.conflicts,
          suggestions: data.suggestions,
        },
      });
      return false;
    }

    if (!res.ok) {
      const data = await res.json();
      pushChatMessage({ role: "agent", text: data.error ?? "Something went wrong." });
      return false;
    }

    await loadEvents();
    return true;
  }

  function handleDragReschedule(event: SerializedEvent, newStart: Date, newEnd: Date) {
    if (isVirtualInstanceId(event.id)) {
      submitViaChat(
        "/api/events",
        "POST",
        {
          title: event.title,
          category: event.category,
          startTime: newStart.toISOString(),
          endTime: newEnd.toISOString(),
          recurrenceParentId: event.recurrenceParentId!,
          exceptionDate: event.startTime,
        },
        undefined,
        `Moving "${event.title}" clashes with an existing event.`,
      );
      return;
    }
    submitViaChat(
      `/api/events/${event.id}`,
      "PATCH",
      {
        title: event.title,
        category: event.category,
        startTime: newStart.toISOString(),
        endTime: newEnd.toISOString(),
      },
      event.id,
      `Moving "${event.title}" clashes with an existing event.`,
    );
  }

  async function handleResolveClashMessage(
    messageId: string,
    resolution: ClashResolutionType | "cancel",
  ) {
    const message = chatMessages.find((m) => m.id === messageId);
    if (!message?.clashPrompt) return;

    if (resolution === "cancel") {
      setChatMessages((msgs) =>
        msgs.map((m) =>
          m.id === messageId
            ? { ...m, clashPrompt: { ...m.clashPrompt!, resolved: "cancelled" } }
            : m,
        ),
      );
      return;
    }

    const { input, excludeId } = message.clashPrompt;
    const url = excludeId ? `/api/events/${excludeId}` : "/api/events";
    const method = excludeId ? "PATCH" : "POST";
    const ok = await submitViaChat(url, method, input, excludeId, "", resolution);
    if (ok) {
      pushChatMessage({ role: "agent", text: formatConfirmation(excludeId ? "update" : "create", input) });
    }
    setChatMessages((msgs) =>
      msgs.map((m) =>
        m.id === messageId ? { ...m, clashPrompt: { ...m.clashPrompt!, resolved: resolution } } : m,
      ),
    );
  }

  // Chat-driven create/update/delete via the NL agent (non-recurring targets).
  async function applyChatUpdate(eventId: string, newFields: Partial<EventInput>) {
    const existing = events.find((e) => e.id === eventId);
    if (!existing) {
      pushChatMessage({ role: "agent", text: "Couldn't find that event anymore." });
      return;
    }
    const merged: EventInput = {
      title: newFields.title ?? existing.title,
      category: newFields.category ?? existing.category,
      startTime: newFields.startTime ?? existing.startTime,
      endTime: newFields.endTime ?? existing.endTime,
    };
    const ok = await submitViaChat(
      `/api/events/${eventId}`,
      "PATCH",
      merged,
      eventId,
      `Updating "${merged.title}" clashes with an existing event.`,
    );
    if (ok) pushChatMessage({ role: "agent", text: formatConfirmation("update", merged) });
  }

  async function applyChatDelete(eventId: string, title: string) {
    await fetch(`/api/events/${eventId}`, { method: "DELETE" });
    await loadEvents();
    pushChatMessage({ role: "agent", text: `Deleted "${title}" ✅` });
  }

  // Chat-driven recurring-event scoping: just this instance, this and
  // future, or all instances. `target.isMasterRow` edits always behave
  // like "all" (there's no clean way to edit "just occurrence #1" without
  // restructuring the series, so that case is intentionally simplified).
  async function applyRecurrenceScope(
    action: "update" | "delete",
    newFields: Partial<EventInput>,
    target: RecurrenceScopeTarget,
    scope: RecurrenceScope,
  ) {
    const effectiveScope: RecurrenceScope = target.isMasterRow ? "all" : scope;

    if (effectiveScope === "all") {
      if (action === "delete") {
        await fetch(`/api/events/${target.masterId}`, { method: "DELETE" });
        await loadEvents();
        pushChatMessage({ role: "agent", text: `Deleted the entire "${target.title}" series ✅` });
        return;
      }
      const master = events.find((e) => e.id === target.masterId);
      if (!master) {
        pushChatMessage({ role: "agent", text: "Couldn't find that series anymore." });
        return;
      }
      const merged: EventInput = {
        title: newFields.title ?? master.title,
        category: newFields.category ?? master.category,
        startTime: newFields.startTime ?? master.startTime,
        endTime: newFields.endTime ?? master.endTime,
      };
      const ok = await submitViaChat(
        `/api/events/${target.masterId}`,
        "PATCH",
        merged,
        target.masterId,
        `Updating "${merged.title}" clashes with an existing event.`,
      );
      if (ok) pushChatMessage({ role: "agent", text: `${formatConfirmation("update", merged)} (entire series)` });
      return;
    }

    if (effectiveScope === "future") {
      const master = events.find((e) => e.id === target.masterId);
      if (!master?.recurrenceRule) {
        pushChatMessage({ role: "agent", text: "Couldn't find that series anymore." });
        return;
      }
      const oldRule = parseRecurrenceRule(master.recurrenceRule);
      if (!oldRule) {
        pushChatMessage({ role: "agent", text: "Couldn't parse that series' recurrence." });
        return;
      }

      const splitDate = new Date(target.occurrenceStart);
      const { oldRuleUpdated, newRule } = splitRuleAtDate(oldRule, new Date(master.startTime), splitDate);

      await fetch(`/api/events/${target.masterId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: master.title,
          category: master.category,
          startTime: master.startTime,
          endTime: master.endTime,
          recurrenceRule: formatRecurrenceRule(oldRuleUpdated),
        }),
      });

      if (action === "delete") {
        await loadEvents();
        pushChatMessage({ role: "agent", text: `Deleted "${target.title}" and all future occurrences ✅` });
        return;
      }

      const merged: EventInput = {
        title: newFields.title ?? target.title,
        category: newFields.category ?? target.category,
        startTime: newFields.startTime ?? target.occurrenceStart,
        endTime: newFields.endTime ?? target.occurrenceEnd,
        recurrenceRule: formatRecurrenceRule(newRule),
      };
      const ok = await submitViaChat(
        "/api/events",
        "POST",
        merged,
        undefined,
        `Updating "${merged.title}" clashes with an existing event.`,
      );
      if (ok) pushChatMessage({ role: "agent", text: `${formatConfirmation("update", merged)} (this and future)` });
      return;
    }

    // effectiveScope === "this" (target is guaranteed not the master row here)
    const isVirtual = isVirtualInstanceId(target.id);

    if (!isVirtual) {
      if (action === "delete") {
        await fetch(`/api/events/${target.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: target.title,
            category: target.category,
            startTime: target.occurrenceStart,
            endTime: target.occurrenceEnd,
            isCancelled: true,
          }),
        });
        await loadEvents();
        pushChatMessage({ role: "agent", text: `Deleted "${target.title}" ✅` });
        return;
      }
      const merged: EventInput = {
        title: newFields.title ?? target.title,
        category: newFields.category ?? target.category,
        startTime: newFields.startTime ?? target.occurrenceStart,
        endTime: newFields.endTime ?? target.occurrenceEnd,
      };
      const ok = await submitViaChat(
        `/api/events/${target.id}`,
        "PATCH",
        merged,
        target.id,
        `Updating "${merged.title}" clashes with an existing event.`,
      );
      if (ok) pushChatMessage({ role: "agent", text: formatConfirmation("update", merged) });
      return;
    }

    // virtual instance — detach into a real exception row
    if (action === "delete") {
      await fetch("/api/events", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: target.title,
          category: target.category,
          startTime: target.occurrenceStart,
          endTime: target.occurrenceEnd,
          recurrenceParentId: target.masterId,
          exceptionDate: target.occurrenceStart,
          isCancelled: true,
          resolution: "keep",
        }),
      });
      await loadEvents();
      pushChatMessage({ role: "agent", text: `Deleted "${target.title}" ✅` });
      return;
    }

    const merged: EventInput = {
      title: newFields.title ?? target.title,
      category: newFields.category ?? target.category,
      startTime: newFields.startTime ?? target.occurrenceStart,
      endTime: newFields.endTime ?? target.occurrenceEnd,
      recurrenceParentId: target.masterId,
      exceptionDate: target.occurrenceStart,
    };
    const ok = await submitViaChat(
      "/api/events",
      "POST",
      merged,
      undefined,
      `Updating "${merged.title}" clashes with an existing event.`,
    );
    if (ok) pushChatMessage({ role: "agent", text: formatConfirmation("update", merged) });
  }

  async function handleSendChatMessage(text: string) {
    pushChatMessage({ role: "user", text });
    setAgentLoading(true);
    try {
      const res = await fetch("/api/agent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text }),
      });
      const data = await res.json();

      switch (data.type) {
        case "message":
          pushChatMessage({ role: "agent", text: data.text });
          break;
        case "create": {
          const ok = await submitViaChat(
            "/api/events",
            "POST",
            data.input,
            undefined,
            `Adding "${data.input.title}" clashes with an existing event.`,
          );
          if (ok) pushChatMessage({ role: "agent", text: formatConfirmation("create", data.input) });
          break;
        }
        case "update":
          await applyChatUpdate(data.eventId, data.newFields);
          break;
        case "delete":
          await applyChatDelete(data.eventId, data.matchedTitle);
          break;
        case "add-notice": {
          await fetch("/api/notices", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(data.input),
          });
          await loadNotices();
          pushChatMessage({ role: "agent", text: `Added notice "${data.input.title}" ✅` });
          break;
        }
        case "complete-notice": {
          await fetch(`/api/notices/${data.noticeId}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ status: "completed" }),
          });
          await loadNotices();
          pushChatMessage({ role: "agent", text: `Completed "${data.matchedTitle}" ✅` });
          break;
        }
        case "disambiguate":
          pushChatMessage({
            role: "agent",
            text: "I found a few possible matches.",
            disambiguation: {
              action: data.action,
              newFields: data.newFields,
              candidates: data.candidates,
            },
          });
          break;
        case "recurrence-scope":
          pushChatMessage({
            role: "agent",
            text: `"${data.target.title}" repeats — which instances should this apply to?`,
            recurrenceScopePrompt: {
              action: data.action,
              newFields: data.newFields,
              target: data.target,
            },
          });
          break;
        default:
          pushChatMessage({ role: "agent", text: "Something went wrong." });
      }
    } catch {
      pushChatMessage({ role: "agent", text: "Could not reach the local agent." });
    } finally {
      setAgentLoading(false);
    }
  }

  async function handleChooseCandidate(messageId: string, choice: string) {
    const message = chatMessages.find((m) => m.id === messageId);
    if (!message?.disambiguation) return;

    if (choice === "cancel") {
      setChatMessages((msgs) =>
        msgs.map((m) =>
          m.id === messageId
            ? { ...m, disambiguation: { ...m.disambiguation!, resolved: "cancelled" } }
            : m,
        ),
      );
      return;
    }

    const { action, newFields, candidates } = message.disambiguation;
    const candidate = candidates.find((c) => c.id === choice);
    if (!candidate) return;

    const isRecurring = Boolean(candidate.recurrenceRule || candidate.recurrenceParentId);
    if (isRecurring) {
      const masterId = candidate.recurrenceRule ? candidate.id : candidate.recurrenceParentId!;
      pushChatMessage({
        role: "agent",
        text: `"${candidate.title}" repeats — which instances should this apply to?`,
        recurrenceScopePrompt: {
          action,
          newFields,
          target: {
            id: candidate.id,
            masterId,
            isMasterRow: candidate.id === masterId,
            occurrenceStart: candidate.startTime,
            occurrenceEnd: candidate.endTime,
            title: candidate.title,
            category: candidate.category,
          },
        },
      });
    } else if (action === "update") {
      await applyChatUpdate(choice, newFields);
    } else {
      await applyChatDelete(choice, candidate.title);
    }

    setChatMessages((msgs) =>
      msgs.map((m) =>
        m.id === messageId ? { ...m, disambiguation: { ...m.disambiguation!, resolved: choice } } : m,
      ),
    );
  }

  async function handleRecurrenceScopeChoice(messageId: string, choice: RecurrenceScope | "cancel") {
    const message = chatMessages.find((m) => m.id === messageId);
    if (!message?.recurrenceScopePrompt) return;

    if (choice === "cancel") {
      setChatMessages((msgs) =>
        msgs.map((m) =>
          m.id === messageId
            ? { ...m, recurrenceScopePrompt: { ...m.recurrenceScopePrompt!, resolved: "cancelled" } }
            : m,
        ),
      );
      return;
    }

    const { action, newFields, target } = message.recurrenceScopePrompt;
    await applyRecurrenceScope(action, newFields, target, choice);
    setChatMessages((msgs) =>
      msgs.map((m) =>
        m.id === messageId
          ? { ...m, recurrenceScopePrompt: { ...m.recurrenceScopePrompt!, resolved: choice } }
          : m,
      ),
    );
  }

  function goToMonth(direction: -1 | 1) {
    setView((v) => {
      const base = v.mode === "month" ? v.monthDate : v.date;
      const next = new Date(base.getFullYear(), base.getMonth() + direction, 1);
      return { mode: "month", monthDate: next };
    });
  }

  function goToToday() {
    setView({ mode: "month", monthDate: new Date() });
  }

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-6 px-4 py-10 pb-56 sm:px-6">
      <header className="flex items-center justify-between">
        <div>
          <h1 className="font-display text-2xl text-foreground">
            <span className="text-neon-cyan">chrono</span>
            <span className="text-muted"> // scheduler</span>
          </h1>
          <p className="text-sm text-muted">Local-only event timeline</p>
        </div>
        <button
          onClick={() => setModal({ mode: "create" })}
          className="rounded border border-neon-magenta/60 bg-neon-magenta/10 px-4 py-2 text-sm font-medium text-neon-magenta shadow-[0_0_12px_-4px_var(--neon-magenta)] transition hover:bg-neon-magenta/20"
        >
          + New Event
        </button>
      </header>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-4 lg:items-start">
        <div className="lg:col-span-1">
          <ContestsPanel
            contests={contests}
            onRefresh={handleRefreshContests}
            refreshing={contestsRefreshing}
          />
        </div>

        <div className="min-w-0 lg:col-span-2">
          {loading ? (
            <p className="text-muted">Loading timeline...</p>
          ) : view.mode === "month" ? (
            <CalendarMonth
              monthDate={view.monthDate}
              events={monthEvents}
              onSelectDay={(date) => setView({ mode: "day", date })}
              onNavigate={goToMonth}
              onToday={goToToday}
            />
          ) : (
            <div className="flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <button
                  onClick={() => setView({ mode: "month", monthDate: view.date })}
                  className="rounded border border-white/10 px-3 py-1.5 text-xs text-muted hover:border-neon-cyan/50 hover:text-neon-cyan"
                >
                  &larr; Month
                </button>
                <h2 className="font-display text-sm text-foreground">
                  {dayLongLabel(view.date)}
                </h2>
              </div>
              <DayTimeline
                date={view.date}
                events={dayEvents}
                onEdit={(event) => setModal({ mode: "edit", event })}
                onDelete={handleDelete}
                onReschedule={handleDragReschedule}
              />
            </div>
          )}
        </div>

        <div className="lg:col-span-1">
          <Noticeboard
            notices={notices}
            onToggleComplete={handleToggleNoticeComplete}
            onDelete={handleDeleteNotice}
            onEdit={handleEditNotice}
          />
        </div>
      </div>

      {modal.mode === "create" && !clash && (
        <Modal onClose={() => setModal({ mode: "closed" })}>
          <EventForm
            initial={modal.initial}
            submitLabel="Create"
            onCancel={() => setModal({ mode: "closed" })}
            onSubmit={handleCreate}
          />
        </Modal>
      )}

      {modal.mode === "edit" && !clash && (
        <Modal onClose={() => setModal({ mode: "closed" })}>
          <EventForm
            initial={modal.event}
            submitLabel="Save changes"
            onCancel={() => setModal({ mode: "closed" })}
            onSubmit={(input) => handleUpdate(modal.event, input)}
          />
        </Modal>
      )}

      {clash && (
        <Modal
          onClose={() => {
            setClash(null);
          }}
        >
          <ClashModal
            pendingInput={clash.input}
            conflicts={clash.conflicts}
            suggestions={clash.suggestions}
            onResolve={handleResolve}
            onCancel={() => setClash(null)}
          />
        </Modal>
      )}

      {error && (
        <div className="fixed bottom-56 left-1/2 -translate-x-1/2 rounded border border-neon-alert/50 bg-surface px-4 py-2 text-sm text-neon-alert shadow-[0_0_16px_-4px_var(--neon-alert)]">
          {error}
        </div>
      )}

      <ChatDock
        messages={chatMessages}
        loading={agentLoading}
        onSend={handleSendChatMessage}
        onResolveClash={handleResolveClashMessage}
        onChooseCandidate={handleChooseCandidate}
        onChooseRecurrenceScope={handleRecurrenceScopeChoice}
      />
    </div>
  );
}
