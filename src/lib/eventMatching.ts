import type { EventCategory } from "./types";

type MatchableEvent = {
  title: string;
  category: EventCategory;
  startTime: Date | string;
};

export type MatchCandidate<T extends MatchableEvent> = { event: T; score: number };

function normalize(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function titleSimilarity(reference: string, candidate: string): number {
  const a = normalize(reference);
  const b = normalize(candidate);
  if (!a || !b) return 0;
  if (a === b) return 1;
  if (a.includes(b) || b.includes(a)) return 0.85;

  const wordsA = new Set(a.split(" "));
  const wordsB = new Set(b.split(" "));
  const intersection = [...wordsA].filter((w) => wordsB.has(w)).length;
  const union = new Set([...wordsA, ...wordsB]).size;
  return union === 0 ? 0 : (intersection / union) * 0.7;
}

function isSameCalendarDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

/**
 * Fuzzy-matches a natural-language reference ("gym", "tomorrow's meeting")
 * against existing events, for chat-driven update/delete. Title similarity
 * dominates the score. When an explicit anchor date is given (e.g. the
 * agent resolved "tomorrow" to a date), landing on that exact calendar day
 * is a strong disambiguating signal; otherwise time proximity to now is
 * only a minor tie-breaker.
 */
export function findMatchingEvents<T extends MatchableEvent>(
  referenceTitle: string,
  events: T[],
  options: { category?: EventCategory | null; anchorDate?: Date | null } = {},
): MatchCandidate<T>[] {
  const now = new Date();
  const anchor = options.anchorDate ?? now;

  const scored = events.map((event) => {
    let score = titleSimilarity(referenceTitle, event.title);
    if (options.category && event.category === options.category) {
      score += 0.15;
    }

    const eventDate = new Date(event.startTime);
    if (options.anchorDate && isSameCalendarDay(eventDate, options.anchorDate)) {
      score += 0.4;
    }

    const hoursDiff = Math.abs(eventDate.getTime() - anchor.getTime()) / 3_600_000;
    score += Math.max(0, 0.1 - (hoursDiff / (24 * 7)) * 0.1);

    return { event, score };
  });

  return scored.filter((s) => s.score > 0.25).sort((a, b) => b.score - a.score);
}
