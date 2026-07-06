"use client";

import { useState } from "react";
import { formatTime } from "@/lib/dateUtils";
import { EVENT_CATEGORY_STYLES } from "@/lib/eventStyles";
import type { ChatMessage } from "@/lib/chat";
import type { ClashResolutionType } from "@/lib/types";

const RESOLUTION_LABELS: Record<ClashResolutionType | "cancelled", string> = {
  keep: "Kept both (allowed overlap)",
  bumpNew: "Bumped the new event",
  bumpExisting: "Bumped the existing event(s)",
  cancelled: "Cancelled",
};

export function ClashChatCard({
  prompt,
  onResolve,
}: {
  prompt: NonNullable<ChatMessage["clashPrompt"]>;
  onResolve: (resolution: ClashResolutionType | "cancel") => Promise<void> | void;
}) {
  const [submitting, setSubmitting] = useState<string | null>(null);

  if (prompt.resolved) {
    return (
      <div className="rounded border border-white/10 bg-void/40 px-3 py-2 text-xs text-muted">
        {RESOLUTION_LABELS[prompt.resolved]}
      </div>
    );
  }

  async function handle(resolution: ClashResolutionType | "cancel") {
    setSubmitting(resolution);
    try {
      await onResolve(resolution);
    } finally {
      setSubmitting(null);
    }
  }

  return (
    <div className="flex flex-col gap-3 rounded-md border border-neon-alert/50 bg-surface p-3 shadow-[0_0_20px_-8px_var(--neon-alert)]">
      <div className="flex items-center gap-2">
        <span className="h-2 w-2 animate-pulse-glow rounded-full bg-neon-alert shadow-[0_0_8px_1px_var(--neon-alert)]" />
        <p className="text-xs uppercase tracking-widest text-neon-alert">
          Schedule conflict
        </p>
      </div>

      <div className="flex flex-col gap-1.5">
        {prompt.conflicts.map((event) => {
          const style = EVENT_CATEGORY_STYLES[event.category];
          return (
            <div
              key={event.id}
              className={`flex items-center gap-2 rounded border px-2 py-1 text-xs ${style.border} ${style.bg}`}
            >
              <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${style.dot}`} />
              <span className="text-foreground">{event.title}</span>
              <span className={style.text}>
                {formatTime(event.startTime)}&ndash;{formatTime(event.endTime)}
              </span>
            </div>
          );
        })}
      </div>

      <div className="flex flex-col gap-1.5">
        <button
          onClick={() => handle("keep")}
          disabled={submitting !== null}
          className="rounded border border-white/10 px-3 py-1.5 text-left text-xs text-foreground transition hover:border-neon-purple/50 hover:bg-neon-purple/5 disabled:opacity-50"
        >
          Keep both {submitting === "keep" && "..."}
        </button>
        <button
          onClick={() => handle("bumpNew")}
          disabled={submitting !== null}
          className="rounded border border-white/10 px-3 py-1.5 text-left text-xs text-foreground transition hover:border-neon-cyan/50 hover:bg-neon-cyan/5 disabled:opacity-50"
        >
          Bump new to{" "}
          <span className="text-neon-cyan">
            {formatTime(prompt.suggestions.bumpNew.startTime)}&ndash;
            {formatTime(prompt.suggestions.bumpNew.endTime)}
          </span>{" "}
          {submitting === "bumpNew" && "..."}
        </button>
        <button
          onClick={() => handle("bumpExisting")}
          disabled={submitting !== null}
          className="rounded border border-white/10 px-3 py-1.5 text-left text-xs text-foreground transition hover:border-neon-magenta/50 hover:bg-neon-magenta/5 disabled:opacity-50"
        >
          Bump existing to make room {submitting === "bumpExisting" && "..."}
        </button>
        <button
          onClick={() => handle("cancel")}
          disabled={submitting !== null}
          className="rounded border border-white/10 px-3 py-1.5 text-left text-xs text-muted transition hover:border-white/25 hover:text-foreground disabled:opacity-50"
        >
          Cancel {submitting === "cancel" && "..."}
        </button>
      </div>
    </div>
  );
}
