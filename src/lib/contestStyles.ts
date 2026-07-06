import type { ContestPlatform } from "./types";

// Distinct from the Noticeboard's urgency palette (red/orange/yellow/green)
// so the two panels' dots are never visually confused.
export const CONTEST_PLATFORM_STYLES: Record<
  ContestPlatform,
  { label: string; text: string; border: string; bg: string; dot: string }
> = {
  codeforces: {
    label: "Codeforces",
    text: "text-neon-magenta",
    border: "border-neon-magenta/50",
    bg: "bg-neon-magenta/10",
    dot: "bg-neon-magenta shadow-[0_0_8px_1px_var(--neon-magenta)]",
  },
  atcoder: {
    label: "AtCoder",
    text: "text-neon-blue",
    border: "border-neon-blue/50",
    bg: "bg-neon-blue/10",
    dot: "bg-neon-blue shadow-[0_0_8px_1px_var(--neon-blue)]",
  },
};
