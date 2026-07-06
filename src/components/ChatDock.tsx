"use client";

import { useEffect, useRef, useState } from "react";
import { ClashChatCard } from "./ClashChatCard";
import { formatTime } from "@/lib/dateUtils";
import { EVENT_CATEGORY_STYLES } from "@/lib/eventStyles";
import type { ChatMessage, RecurrenceScope } from "@/lib/chat";
import type { ClashResolutionType } from "@/lib/types";

export function ChatDock({
  messages,
  loading,
  onSend,
  onResolveClash,
  onChooseCandidate,
  onChooseRecurrenceScope,
}: {
  messages: ChatMessage[];
  loading: boolean;
  onSend: (text: string) => void;
  onResolveClash: (messageId: string, resolution: ClashResolutionType | "cancel") => void;
  onChooseCandidate: (messageId: string, choice: string | "cancel") => void;
  onChooseRecurrenceScope: (messageId: string, choice: RecurrenceScope | "cancel") => void;
}) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [text, setText] = useState("");

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight });
  }, [messages]);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!text.trim() || loading) return;
    onSend(text.trim());
    setText("");
  }

  return (
    <div className="fixed inset-x-0 bottom-0 z-40 border-t border-neon-purple/30 bg-void/95 backdrop-blur-sm">
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-2 px-4 py-3 sm:px-6">
        <div className="flex items-center gap-2">
          <span className="h-1.5 w-1.5 rounded-full bg-neon-purple shadow-[0_0_6px_1px_var(--neon-purple)]" />
          <p className="font-display text-xs uppercase tracking-widest text-neon-purple">
            Agent
          </p>
        </div>

        {messages.length > 0 && (
          <div ref={scrollRef} className="flex max-h-32 flex-col gap-2 overflow-y-auto">
            {messages.map((message) => (
              <div
                key={message.id}
                className={message.role === "user" ? "self-end" : "self-start"}
              >
                {message.clashPrompt ? (
                  <ClashChatCard
                    prompt={message.clashPrompt}
                    onResolve={(resolution) => onResolveClash(message.id, resolution)}
                  />
                ) : message.disambiguation ? (
                  <DisambiguationCard
                    disambiguation={message.disambiguation}
                    onChoose={(choice) => onChooseCandidate(message.id, choice)}
                  />
                ) : message.recurrenceScopePrompt ? (
                  <RecurrenceScopeCard
                    prompt={message.recurrenceScopePrompt}
                    onChoose={(choice) => onChooseRecurrenceScope(message.id, choice)}
                  />
                ) : (
                  <p
                    className={`max-w-md rounded px-3 py-1.5 text-sm ${
                      message.role === "user"
                        ? "bg-neon-cyan/10 text-neon-cyan"
                        : "bg-surface text-foreground"
                    }`}
                  >
                    {message.text}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}

        <form onSubmit={handleSubmit} className="flex items-center gap-2">
          <span className="text-neon-purple">{">"}</span>
          <input
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={`Try "gym at 6pm", "every Monday yoga", or "cancel tomorrow's meeting"`}
            disabled={loading}
            className="flex-1 bg-transparent py-1 text-sm text-foreground placeholder:text-muted outline-none"
          />
          <button
            type="submit"
            disabled={loading || !text.trim()}
            className="rounded border border-neon-purple/60 bg-neon-purple/10 px-3 py-1 text-sm text-neon-purple transition hover:bg-neon-purple/20 disabled:opacity-40"
          >
            {loading ? "..." : "Send"}
          </button>
        </form>
      </div>
    </div>
  );
}

function DisambiguationCard({
  disambiguation,
  onChoose,
}: {
  disambiguation: NonNullable<ChatMessage["disambiguation"]>;
  onChoose: (choice: string | "cancel") => void;
}) {
  if (disambiguation.resolved) {
    return (
      <div className="rounded border border-white/10 bg-void/40 px-3 py-2 text-xs text-muted">
        {disambiguation.resolved === "cancelled" ? "Cancelled" : "Done"}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2 rounded-md border border-neon-purple/40 bg-surface p-3">
      <p className="text-xs text-muted">Which one did you mean?</p>
      <div className="flex flex-col gap-1.5">
        {disambiguation.candidates.map((candidate) => {
          const style = EVENT_CATEGORY_STYLES[candidate.category];
          return (
            <button
              key={candidate.id}
              onClick={() => onChoose(candidate.id)}
              className={`flex items-center gap-2 rounded border px-2 py-1.5 text-left text-xs transition ${style.border} ${style.bg} hover:${style.glow}`}
            >
              <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${style.dot}`} />
              <span className="text-foreground">{candidate.title}</span>
              <span className={style.text}>
                {formatTime(candidate.startTime)}&ndash;{formatTime(candidate.endTime)}
              </span>
              {candidate.recurrenceRule || candidate.recurrenceParentId ? (
                <span className="text-[10px] text-muted">(recurring)</span>
              ) : null}
            </button>
          );
        })}
        <button
          onClick={() => onChoose("cancel")}
          className="rounded border border-white/10 px-2 py-1.5 text-left text-xs text-muted hover:border-white/25 hover:text-foreground"
        >
          None of these
        </button>
      </div>
    </div>
  );
}

function RecurrenceScopeCard({
  prompt,
  onChoose,
}: {
  prompt: NonNullable<ChatMessage["recurrenceScopePrompt"]>;
  onChoose: (choice: RecurrenceScope | "cancel") => void;
}) {
  if (prompt.resolved) {
    return (
      <div className="rounded border border-white/10 bg-void/40 px-3 py-2 text-xs text-muted">
        {prompt.resolved === "cancelled" ? "Cancelled" : "Done"}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2 rounded-md border border-neon-blue/40 bg-surface p-3">
      <p className="text-xs text-muted">
        &quot;{prompt.target.title}&quot; repeats. Apply this to:
      </p>
      <div className="flex flex-col gap-1.5">
        <button
          onClick={() => onChoose("this")}
          className="rounded border border-white/10 px-3 py-1.5 text-left text-xs text-foreground transition hover:border-neon-blue/50 hover:bg-neon-blue/5"
        >
          Just this instance
        </button>
        <button
          onClick={() => onChoose("future")}
          className="rounded border border-white/10 px-3 py-1.5 text-left text-xs text-foreground transition hover:border-neon-blue/50 hover:bg-neon-blue/5"
        >
          This and future instances
        </button>
        <button
          onClick={() => onChoose("all")}
          className="rounded border border-white/10 px-3 py-1.5 text-left text-xs text-foreground transition hover:border-neon-blue/50 hover:bg-neon-blue/5"
        >
          All instances
        </button>
        <button
          onClick={() => onChoose("cancel")}
          className="rounded border border-white/10 px-3 py-1.5 text-left text-xs text-muted hover:border-white/25 hover:text-foreground"
        >
          Cancel
        </button>
      </div>
    </div>
  );
}
