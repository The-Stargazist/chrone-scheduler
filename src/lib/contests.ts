import type { SerializedContest } from "./types";

export type ContestTab = "current" | "past";

export function classifyContestTab(contest: SerializedContest, now: Date = new Date()): ContestTab {
  return new Date(contest.startTime).getTime() >= now.getTime() ? "current" : "past";
}

export function formatStartsIn(startTime: string, now: Date = new Date()): string {
  const diffMs = new Date(startTime).getTime() - now.getTime();
  if (diffMs <= 0) return "Starting now";
  const diffMin = Math.round(diffMs / 60_000);
  if (diffMin < 60) return `Starts in ${diffMin} min`;
  const diffHours = Math.round(diffMs / 3_600_000);
  if (diffHours < 48) return `Starts in ${diffHours} hr${diffHours === 1 ? "" : "s"}`;
  const diffDays = Math.round(diffMs / 86_400_000);
  return `Starts in ${diffDays} days`;
}

export function formatPastStart(startTime: string, now: Date = new Date()): string {
  const diffDays = Math.floor((now.getTime() - new Date(startTime).getTime()) / 86_400_000);
  if (diffDays <= 0) return "Started today";
  if (diffDays === 1) return "1 day ago";
  return `${diffDays} days ago`;
}

export function formatDuration(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}
