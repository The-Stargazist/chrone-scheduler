export type EventCategory =
  | "fitness"
  | "work"
  | "social"
  | "personal"
  | "errand"
  | "other";

export type SerializedEvent = {
  id: string;
  title: string;
  category: EventCategory;
  startTime: string;
  endTime: string;
  createdAt: string;
  updatedAt: string;
  recurrenceRule: string | null;
  recurrenceParentId: string | null;
  exceptionDate: string | null;
  isCancelled: boolean;
};

export type EventInput = {
  title: string;
  category: EventCategory;
  startTime: string;
  endTime: string;
  // Recurrence linkage — optional, used when creating a new recurring
  // series (recurrenceRule) or detaching a single occurrence into a real
  // exception row (recurrenceParentId + exceptionDate [+ isCancelled]).
  recurrenceRule?: string | null;
  recurrenceParentId?: string | null;
  exceptionDate?: string | null;
  isCancelled?: boolean;
};

export type ClashResolutionType = "keep" | "bumpNew" | "bumpExisting";

export type ClashSuggestions = {
  bumpNew: { startTime: string; endTime: string };
  bumpExisting: {
    id: string;
    title: string;
    startTime: string;
    endTime: string;
  }[];
};

export type ClashResponse = {
  conflict: true;
  conflicts: SerializedEvent[];
  suggestions: ClashSuggestions;
};

export type NoticeStatus = "open" | "completed";

export type SerializedNotice = {
  id: string;
  title: string;
  dueDate: string | null;
  status: NoticeStatus;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export type NoticeInput = {
  title: string;
  dueDate?: string | null;
};

export type ContestPlatform = "codeforces" | "atcoder";

export type SerializedContest = {
  id: string;
  platform: ContestPlatform;
  name: string;
  url: string;
  startTime: string;
  durationMinutes: number;
  lastSyncedAt: string;
};
