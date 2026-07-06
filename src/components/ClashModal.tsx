"use client";

import { useState } from "react";
import { formatTime } from "@/lib/dateUtils";
import { EVENT_CATEGORY_STYLES } from "@/lib/eventStyles";
import type { ClashResolutionType, ClashSuggestions, EventInput, SerializedEvent } from "@/lib/types";

export function ClashModal({
  pendingInput,
  conflicts,
  suggestions,
  onResolve,
  onCancel,
}: {
  pendingInput: EventInput;
  conflicts: SerializedEvent[];
  suggestions: ClashSuggestions;
  onResolve: (resolution: ClashResolutionType) => Promise<void> | void;
  onCancel: () => void;
}) {
  const [submitting, setSubmitting] = useState<ClashResolutionType | null>(null);

  async function handle(resolution: ClashResolutionType) {
    setSubmitting(resolution);
    try {
      await onResolve(resolution);
    } finally {
      setSubmitting(null);
    }
  }

  return (
    <div className="flex flex-col gap-5 rounded-md border border-neon-alert/50 bg-surface p-5 shadow-[0_0_28px_-6px_var(--neon-alert)]">
      <div className="flex items-center gap-2">
        <span className="h-2.5 w-2.5 animate-pulse-glow rounded-full bg-neon-alert shadow-[0_0_10px_2px_var(--neon-alert)]" />
        <h2 className="font-display text-lg uppercase tracking-widest text-neon-alert">
          Schedule Conflict
        </h2>
      </div>

      <div className="rounded border border-neon-alert/30 bg-neon-alert/5 px-4 py-3">
        <p className="text-xs uppercase tracking-widest text-muted">Adding</p>
        <p className="text-foreground">
          <span className="font-medium">{pendingInput.title}</span>{" "}
          <span className="text-muted">
            {formatTime(pendingInput.startTime)}&ndash;{formatTime(pendingInput.endTime)}
          </span>
        </p>
      </div>

      <div className="flex flex-col gap-2">
        <p className="text-xs uppercase tracking-widest text-muted">
          Clashes with
        </p>
        {conflicts.map((event) => {
          const style = EVENT_CATEGORY_STYLES[event.category];
          return (
            <div
              key={event.id}
              className={`flex items-center gap-3 rounded border px-3 py-2 ${style.border} ${style.bg}`}
            >
              <span className={`h-2 w-2 shrink-0 rounded-full ${style.dot}`} />
              <span className="text-foreground">{event.title}</span>
              <span className={`text-xs ${style.text}`}>
                {formatTime(event.startTime)}&ndash;{formatTime(event.endTime)}
              </span>
            </div>
          );
        })}
      </div>

      <div className="flex flex-col gap-2 border-t border-white/10 pt-4">
        <button
          onClick={() => handle("keep")}
          disabled={submitting !== null}
          className="flex items-center justify-between rounded border border-white/10 px-4 py-2.5 text-left text-sm text-foreground transition hover:border-neon-purple/50 hover:bg-neon-purple/5 disabled:opacity-50"
        >
          <span>Keep both <span className="text-muted">(allow overlap)</span></span>
          {submitting === "keep" && <span className="text-xs text-muted">Saving...</span>}
        </button>

        <button
          onClick={() => handle("bumpNew")}
          disabled={submitting !== null}
          className="flex items-center justify-between rounded border border-white/10 px-4 py-2.5 text-left text-sm text-foreground transition hover:border-neon-cyan/50 hover:bg-neon-cyan/5 disabled:opacity-50"
        >
          <span>
            Bump new event to next free slot{" "}
            <span className="text-neon-cyan">
              {formatTime(suggestions.bumpNew.startTime)}&ndash;
              {formatTime(suggestions.bumpNew.endTime)}
            </span>
          </span>
          {submitting === "bumpNew" && <span className="text-xs text-muted">Saving...</span>}
        </button>

        <div className="rounded border border-white/10 px-4 py-2.5 text-sm">
          <button
            onClick={() => handle("bumpExisting")}
            disabled={submitting !== null}
            className="flex w-full items-center justify-between text-left transition hover:text-neon-magenta disabled:opacity-50"
          >
            <span>Bump existing event(s) to make room</span>
            {submitting === "bumpExisting" && <span className="text-xs text-muted">Saving...</span>}
          </button>
          <div className="mt-2 flex flex-col gap-1 border-t border-white/10 pt-2">
            {suggestions.bumpExisting.map((move) => (
              <p key={move.id} className="text-xs text-muted">
                {move.title} &rarr;{" "}
                <span className="text-neon-magenta">
                  {formatTime(move.startTime)}&ndash;{formatTime(move.endTime)}
                </span>
              </p>
            ))}
          </div>
        </div>

        <button
          onClick={onCancel}
          disabled={submitting !== null}
          className="rounded border border-white/10 px-4 py-2.5 text-left text-sm text-muted transition hover:border-white/25 hover:text-foreground disabled:opacity-50"
        >
          Cancel
        </button>
      </div>
    </div>
  );
}
