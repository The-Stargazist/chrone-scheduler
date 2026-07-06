"use client";

import { useState } from "react";
import { EVENT_CATEGORIES, EVENT_CATEGORY_LABELS, EVENT_CATEGORY_STYLES } from "@/lib/eventStyles";
import type { EventCategory, EventInput } from "@/lib/types";

function toLocalInputValue(iso: string): string {
  const date = new Date(iso);
  const offsetMs = date.getTimezoneOffset() * 60000;
  return new Date(date.getTime() - offsetMs).toISOString().slice(0, 16);
}

function defaultStart(): string {
  const d = new Date();
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  d.setSeconds(0, 0);
  return d.toISOString().slice(0, 16);
}

function defaultEnd(): string {
  const d = new Date();
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset() + 30);
  d.setSeconds(0, 0);
  return d.toISOString().slice(0, 16);
}

export function EventForm({
  initial,
  onSubmit,
  onCancel,
  submitLabel = "Save",
}: {
  initial?: EventInput;
  onSubmit: (input: EventInput) => Promise<void> | void;
  onCancel: () => void;
  submitLabel?: string;
}) {
  const [title, setTitle] = useState(initial?.title ?? "");
  const [category, setCategory] = useState<EventCategory>(initial?.category ?? "other");
  const [categoryTouched, setCategoryTouched] = useState(Boolean(initial?.category));
  const [classifying, setClassifying] = useState(false);
  const [startTime, setStartTime] = useState(
    initial ? toLocalInputValue(initial.startTime) : defaultStart(),
  );
  const [endTime, setEndTime] = useState(
    initial ? toLocalInputValue(initial.endTime) : defaultEnd(),
  );
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleTitleBlur() {
    if (!title.trim() || categoryTouched) return;
    setClassifying(true);
    try {
      const res = await fetch("/api/classify-category", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: title.trim() }),
      });
      if (res.ok) {
        const data = await res.json();
        setCategory(data.category);
      }
    } catch {
      // Auto-categorization is a convenience — silently leave the
      // current selection in place if the local model is unreachable.
    } finally {
      setClassifying(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (!title.trim()) {
      setError("Title is required");
      return;
    }
    const start = new Date(startTime);
    const end = new Date(endTime);
    if (end.getTime() <= start.getTime()) {
      setError("End time must be after start time");
      return;
    }

    setSubmitting(true);
    try {
      await onSubmit({
        title: title.trim(),
        category,
        startTime: start.toISOString(),
        endTime: end.toISOString(),
      });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="flex flex-col gap-4 rounded-md border border-neon-cyan/30 bg-surface p-5 shadow-[0_0_24px_-8px_var(--neon-cyan)]"
    >
      <div className="flex flex-col gap-1.5">
        <label className="text-xs uppercase tracking-widest text-muted">
          Title
        </label>
        <input
          autoFocus
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          onBlur={handleTitleBlur}
          placeholder="e.g. Standup with design team"
          className="rounded border border-white/10 bg-void px-3 py-2 text-foreground outline-none focus:border-neon-cyan focus:shadow-[0_0_0_1px_var(--neon-cyan)]"
        />
      </div>

      <div className="flex flex-col gap-1.5">
        <div className="flex items-center gap-2">
          <label className="text-xs uppercase tracking-widest text-muted">
            Category
          </label>
          {classifying && (
            <span className="text-xs text-neon-cyan">auto-tagging...</span>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          {EVENT_CATEGORIES.map((c) => {
            const style = EVENT_CATEGORY_STYLES[c];
            const active = category === c;
            return (
              <button
                key={c}
                type="button"
                onClick={() => {
                  setCategory(c);
                  setCategoryTouched(true);
                }}
                className={`rounded border px-3 py-1.5 text-sm transition ${
                  active
                    ? `${style.border} ${style.bg} ${style.text} ${style.glow}`
                    : "border-white/10 text-muted hover:border-white/25"
                }`}
              >
                {EVENT_CATEGORY_LABELS[c]}
              </button>
            );
          })}
        </div>
        {!categoryTouched && (
          <p className="text-xs text-muted">
            Auto-tagged from the title once you move on — click a category to override.
          </p>
        )}
      </div>

      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="flex flex-1 flex-col gap-1.5">
          <label className="text-xs uppercase tracking-widest text-muted">
            Start
          </label>
          <input
            type="datetime-local"
            value={startTime}
            onChange={(e) => setStartTime(e.target.value)}
            className="rounded border border-white/10 bg-void px-3 py-2 text-foreground outline-none focus:border-neon-cyan"
          />
        </div>
        <div className="flex flex-1 flex-col gap-1.5">
          <label className="text-xs uppercase tracking-widest text-muted">
            End
          </label>
          <input
            type="datetime-local"
            value={endTime}
            onChange={(e) => setEndTime(e.target.value)}
            className="rounded border border-white/10 bg-void px-3 py-2 text-foreground outline-none focus:border-neon-cyan"
          />
        </div>
      </div>

      {error && (
        <p className="rounded border border-neon-alert/40 bg-neon-alert/10 px-3 py-2 text-sm text-neon-alert">
          {error}
        </p>
      )}

      <div className="flex justify-end gap-3 pt-1">
        <button
          type="button"
          onClick={onCancel}
          className="rounded border border-white/10 px-4 py-2 text-sm text-muted hover:border-white/25 hover:text-foreground"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={submitting}
          className="rounded border border-neon-cyan/60 bg-neon-cyan/10 px-4 py-2 text-sm font-medium text-neon-cyan shadow-[0_0_12px_-4px_var(--neon-cyan)] transition hover:bg-neon-cyan/20 disabled:opacity-50"
        >
          {submitting ? "Saving..." : submitLabel}
        </button>
      </div>
    </form>
  );
}
