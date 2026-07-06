import { EVENT_CATEGORY_LABELS } from "./eventStyles";
import { dayLabel, formatTime12 } from "./dateUtils";
import type {
  ClashResolutionType,
  ClashSuggestions,
  EventCategory,
  EventInput,
  SerializedEvent,
} from "./types";

export type DisambiguationCandidate = {
  id: string;
  title: string;
  category: EventCategory;
  startTime: string;
  endTime: string;
  recurrenceRule?: string | null;
  recurrenceParentId?: string | null;
};

export type RecurrenceScopeTarget = {
  id: string;
  masterId: string;
  isMasterRow: boolean;
  occurrenceStart: string;
  occurrenceEnd: string;
  title: string;
  category: EventCategory;
};

export type RecurrenceScope = "this" | "future" | "all";

export type ChatMessage = {
  id: string;
  role: "user" | "agent";
  text: string;
  clashPrompt?: {
    input: EventInput;
    excludeId?: string;
    conflicts: SerializedEvent[];
    suggestions: ClashSuggestions;
    resolved?: ClashResolutionType | "cancelled";
  };
  disambiguation?: {
    action: "update" | "delete";
    newFields: Partial<EventInput>;
    candidates: DisambiguationCandidate[];
    resolved?: string; // id of the chosen candidate, or "cancelled"
  };
  recurrenceScopePrompt?: {
    action: "update" | "delete";
    newFields: Partial<EventInput>;
    target: RecurrenceScopeTarget;
    resolved?: RecurrenceScope | "cancelled";
  };
};

let counter = 0;
export function nextMessageId(): string {
  counter += 1;
  return `msg_${Date.now()}_${counter}`;
}

export function formatConfirmation(
  action: "create" | "update",
  input: EventInput,
): string {
  const verb = action === "create" ? "Added" : "Updated";
  return `${verb} "${input.title}" — ${EVENT_CATEGORY_LABELS[input.category]} — ${dayLabel(
    input.startTime,
  )} ${formatTime12(input.startTime)}-${formatTime12(input.endTime)} ✅`;
}
