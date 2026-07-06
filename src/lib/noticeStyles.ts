export type NoticeUrgencyTier = "critical" | "soon" | "upcoming" | "calm" | "none";

/**
 * Calendar-day distance to dueDate, not a raw ms/24h division — "due
 * tomorrow at 12:01am" should count as 1 day away, not 0.99.
 */
export function daysUntilDue(dueDate: string, now: Date = new Date()): number {
  const due = new Date(dueDate);
  const startOfDue = new Date(due.getFullYear(), due.getMonth(), due.getDate());
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((startOfDue.getTime() - startOfToday.getTime()) / 86_400_000);
}

export function computeUrgencyTier(
  dueDate: string | null,
  now: Date = new Date(),
): NoticeUrgencyTier {
  if (!dueDate) return "none";
  const days = daysUntilDue(dueDate, now);
  if (days < 3) return "critical";
  if (days < 7) return "soon";
  if (days < 14) return "upcoming";
  return "calm";
}

export const NOTICE_URGENCY_STYLES: Record<
  NoticeUrgencyTier,
  {
    text: string;
    border: string;
    bg: string;
    glow: string;
    dot: string;
    pulse: boolean;
  }
> = {
  critical: {
    text: "text-neon-alert",
    border: "border-neon-alert/60",
    bg: "bg-neon-alert/10",
    glow: "shadow-[0_0_16px_-6px_var(--neon-alert)]",
    dot: "bg-neon-alert shadow-[0_0_8px_1px_var(--neon-alert)]",
    pulse: true,
  },
  soon: {
    text: "text-neon-alert-2",
    border: "border-neon-alert-2/50",
    bg: "bg-neon-alert-2/10",
    glow: "shadow-[0_0_12px_-4px_var(--neon-alert-2)]",
    dot: "bg-neon-alert-2 shadow-[0_0_8px_1px_var(--neon-alert-2)]",
    pulse: false,
  },
  upcoming: {
    text: "text-neon-yellow",
    border: "border-neon-yellow/50",
    bg: "bg-neon-yellow/10",
    glow: "shadow-[0_0_10px_-4px_var(--neon-yellow)]",
    dot: "bg-neon-yellow shadow-[0_0_8px_1px_var(--neon-yellow)]",
    pulse: false,
  },
  calm: {
    text: "text-neon-green",
    border: "border-neon-green/40",
    bg: "bg-neon-green/5",
    glow: "",
    dot: "bg-neon-green shadow-[0_0_8px_1px_var(--neon-green)]",
    pulse: false,
  },
  none: {
    text: "text-muted",
    border: "border-white/10",
    bg: "bg-surface",
    glow: "",
    dot: "bg-muted",
    pulse: false,
  },
};
