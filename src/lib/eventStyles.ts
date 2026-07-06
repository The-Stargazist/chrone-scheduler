import type { EventCategory } from "./types";

export const EVENT_CATEGORY_LABELS: Record<EventCategory, string> = {
  fitness: "Fitness",
  work: "Work",
  social: "Social",
  personal: "Personal",
  errand: "Errand",
  other: "Other",
};

export const EVENT_CATEGORIES: EventCategory[] = [
  "fitness",
  "work",
  "social",
  "personal",
  "errand",
  "other",
];

export const EVENT_CATEGORY_STYLES: Record<
  EventCategory,
  {
    text: string;
    border: string;
    bg: string;
    glow: string;
    hoverGlow: string;
    dot: string;
  }
> = {
  fitness: {
    text: "text-neon-cyan",
    border: "border-neon-cyan/50",
    bg: "bg-neon-cyan/10",
    glow: "shadow-[0_0_12px_-2px_var(--neon-cyan)]",
    hoverGlow: "hover:shadow-[0_0_12px_-2px_var(--neon-cyan)]",
    dot: "bg-neon-cyan shadow-[0_0_8px_1px_var(--neon-cyan)]",
  },
  work: {
    text: "text-neon-magenta",
    border: "border-neon-magenta/50",
    bg: "bg-neon-magenta/10",
    glow: "shadow-[0_0_12px_-2px_var(--neon-magenta)]",
    hoverGlow: "hover:shadow-[0_0_12px_-2px_var(--neon-magenta)]",
    dot: "bg-neon-magenta shadow-[0_0_8px_1px_var(--neon-magenta)]",
  },
  social: {
    text: "text-neon-blue",
    border: "border-neon-blue/50",
    bg: "bg-neon-blue/10",
    glow: "shadow-[0_0_12px_-2px_var(--neon-blue)]",
    hoverGlow: "hover:shadow-[0_0_12px_-2px_var(--neon-blue)]",
    dot: "bg-neon-blue shadow-[0_0_8px_1px_var(--neon-blue)]",
  },
  personal: {
    text: "text-neon-green",
    border: "border-neon-green/50",
    bg: "bg-neon-green/10",
    glow: "shadow-[0_0_12px_-2px_var(--neon-green)]",
    hoverGlow: "hover:shadow-[0_0_12px_-2px_var(--neon-green)]",
    dot: "bg-neon-green shadow-[0_0_8px_1px_var(--neon-green)]",
  },
  errand: {
    text: "text-neon-alert-2",
    border: "border-neon-alert-2/50",
    bg: "bg-neon-alert-2/10",
    glow: "shadow-[0_0_12px_-2px_var(--neon-alert-2)]",
    hoverGlow: "hover:shadow-[0_0_12px_-2px_var(--neon-alert-2)]",
    dot: "bg-neon-alert-2 shadow-[0_0_8px_1px_var(--neon-alert-2)]",
  },
  other: {
    text: "text-neon-purple",
    border: "border-neon-purple/50",
    bg: "bg-neon-purple/10",
    glow: "shadow-[0_0_12px_-2px_var(--neon-purple)]",
    hoverGlow: "hover:shadow-[0_0_12px_-2px_var(--neon-purple)]",
    dot: "bg-neon-purple shadow-[0_0_8px_1px_var(--neon-purple)]",
  },
};
