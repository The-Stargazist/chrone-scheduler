"use client";

import { useMemo, useRef, useState } from "react";
import {
  classifyNoticeTab,
  formatCompletedLabel,
  formatDueLabel,
  toDateInputValue,
  type NoticeTab,
} from "@/lib/notices";
import { computeUrgencyTier, NOTICE_URGENCY_STYLES } from "@/lib/noticeStyles";
import type { NoticeStatus, SerializedNotice } from "@/lib/types";

const TABS: { key: NoticeTab; label: string }[] = [
  { key: "current", label: "Current" },
  { key: "past", label: "Past" },
  { key: "completed", label: "Completed" },
];

export function Noticeboard({
  notices,
  onToggleComplete,
  onDelete,
  onEdit,
}: {
  notices: SerializedNotice[];
  onToggleComplete: (id: string, status: NoticeStatus) => void;
  onDelete: (id: string) => void;
  onEdit: (id: string, fields: { title: string; dueDate: string | null }) => void;
}) {
  const [tab, setTab] = useState<NoticeTab>("current");
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [trashArmed, setTrashArmed] = useState(false);

  const grouped = useMemo(() => {
    const map: Record<NoticeTab, SerializedNotice[]> = { current: [], past: [], completed: [] };
    for (const notice of notices) {
      map[classifyNoticeTab(notice)].push(notice);
    }
    return map;
  }, [notices]);

  const shown = grouped[tab];

  function handleDrop() {
    if (!draggingId) return;
    const notice = notices.find((n) => n.id === draggingId);
    if (notice && confirm(`Delete "${notice.title}"?`)) {
      onDelete(draggingId);
    }
    setDraggingId(null);
    setTrashArmed(false);
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-2">
        <span className="h-1.5 w-1.5 rounded-full bg-neon-yellow shadow-[0_0_6px_1px_var(--neon-yellow)]" />
        <p className="font-display text-xs uppercase tracking-widest text-neon-yellow">
          Noticeboard
        </p>
      </div>

      <div className="flex gap-1.5">
        {TABS.map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            className={`flex-1 rounded border px-2 py-1.5 text-[11px] uppercase tracking-wider transition ${
              tab === t.key
                ? "border-neon-yellow/50 bg-neon-yellow/10 text-neon-yellow"
                : "border-white/10 text-muted hover:border-white/25 hover:text-foreground"
            }`}
          >
            {t.label}
            <span className="ml-1 opacity-60">{grouped[t.key].length}</span>
          </button>
        ))}
      </div>

      {shown.length === 0 ? (
        <p className="rounded border border-white/10 bg-surface px-3 py-4 text-center text-xs text-muted">
          {tab === "current" && "No open notices."}
          {tab === "past" && "Nothing overdue."}
          {tab === "completed" && "Nothing completed yet."}
        </p>
      ) : (
        <div className="grid grid-cols-2 gap-2.5">
          {shown.map((notice, i) => (
            <NoticeCard
              key={notice.id}
              notice={notice}
              rotate={i % 2 === 0 ? "-rotate-1" : "rotate-1"}
              editable={tab === "current"}
              onToggleComplete={onToggleComplete}
              onEdit={onEdit}
              onDragStart={() => setDraggingId(notice.id)}
              onDragEnd={() => {
                setDraggingId(null);
                setTrashArmed(false);
              }}
            />
          ))}
        </div>
      )}

      {draggingId && (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setTrashArmed(true);
          }}
          onDragLeave={() => setTrashArmed(false)}
          onDrop={(e) => {
            e.preventDefault();
            handleDrop();
          }}
          className={`flex items-center justify-center rounded border border-dashed py-3 text-xs transition ${
            trashArmed
              ? "border-neon-alert bg-neon-alert/10 text-neon-alert"
              : "border-white/20 text-muted"
          }`}
        >
          🗑 Drop here to delete
        </div>
      )}
    </div>
  );
}

function NoticeCard({
  notice,
  rotate,
  editable,
  onToggleComplete,
  onEdit,
  onDragStart,
  onDragEnd,
}: {
  notice: SerializedNotice;
  rotate: string;
  editable: boolean;
  onToggleComplete: (id: string, status: NoticeStatus) => void;
  onEdit: (id: string, fields: { title: string; dueDate: string | null }) => void;
  onDragStart: () => void;
  onDragEnd: () => void;
}) {
  const isCompleted = notice.status === "completed";
  const tier = isCompleted ? "none" : computeUrgencyTier(notice.dueDate);
  const style = NOTICE_URGENCY_STYLES[tier];

  const [editing, setEditing] = useState(false);
  const [draftTitle, setDraftTitle] = useState(notice.title);
  const [draftDueDate, setDraftDueDate] = useState(toDateInputValue(notice.dueDate));
  const containerRef = useRef<HTMLDivElement>(null);

  function enterEdit() {
    if (!editable) return;
    setDraftTitle(notice.title);
    setDraftDueDate(toDateInputValue(notice.dueDate));
    setEditing(true);
  }

  function commit() {
    const title = draftTitle.trim();
    if (title.length === 0) {
      setEditing(false);
      return;
    }
    onEdit(notice.id, { title, dueDate: draftDueDate || null });
    setEditing(false);
  }

  function cancel() {
    setEditing(false);
  }

  function handleContainerBlur(e: React.FocusEvent<HTMLDivElement>) {
    const next = e.relatedTarget as Node | null;
    if (next && containerRef.current?.contains(next)) return;
    commit();
  }

  if (editing) {
    return (
      <div
        ref={containerRef}
        onBlur={handleContainerBlur}
        className={`relative flex aspect-square flex-col justify-between rounded-sm border p-2 ${style.border} ${style.bg}`}
      >
        <input
          autoFocus
          value={draftTitle}
          onChange={(e) => setDraftTitle(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") commit();
            if (e.key === "Escape") cancel();
          }}
          className="w-full rounded-sm border border-white/15 bg-void/60 px-1 py-0.5 text-xs text-foreground outline-none focus:border-neon-yellow/50"
        />
        <input
          type="date"
          value={draftDueDate}
          onChange={(e) => setDraftDueDate(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") commit();
            if (e.key === "Escape") cancel();
          }}
          className="w-full rounded-sm border border-white/15 bg-void/60 px-1 py-0.5 text-[10px] text-foreground outline-none focus:border-neon-yellow/50"
        />
      </div>
    );
  }

  return (
    <div
      draggable
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      onDoubleClick={enterEdit}
      className={`relative flex aspect-square cursor-grab flex-col justify-between rounded-sm border p-2 outline outline-1 outline-transparent transition hover:rotate-0 hover:scale-[1.03] hover:outline-white/50 active:cursor-grabbing ${rotate} ${
        isCompleted ? "border-white/10 bg-void/40 opacity-60" : `${style.border} ${style.bg} ${style.glow}`
      }`}
    >
      <span
        className={`absolute bottom-1.5 right-1.5 h-2 w-2 rounded-full ${
          isCompleted ? "bg-muted" : style.dot
        } ${style.pulse && !isCompleted ? "animate-pulse-glow" : ""}`}
      />
      <button
        onClick={() => onToggleComplete(notice.id, isCompleted ? "open" : "completed")}
        aria-label={isCompleted ? "Mark as open" : "Mark as complete"}
        className={`absolute top-1 right-1 h-3.5 w-3.5 rounded-sm border transition ${
          isCompleted
            ? "border-neon-green/60 bg-neon-green/30"
            : "border-white/25 hover:border-neon-green/60 hover:bg-neon-green/10"
        }`}
      />
      <p
        className={`line-clamp-3 pr-3 text-xs leading-snug ${
          isCompleted ? "text-muted line-through" : "text-foreground"
        }`}
      >
        {notice.title}
      </p>
      <p className={`text-[10px] ${isCompleted ? "text-muted" : style.text}`}>
        {isCompleted ? formatCompletedLabel(notice.completedAt) : formatDueLabel(notice.dueDate)}
      </p>
    </div>
  );
}
