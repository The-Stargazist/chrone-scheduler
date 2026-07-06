import { titleSimilarity } from "./eventMatching";
import type { SerializedNotice } from "./types";

export type NoticeMatchCandidate = { notice: SerializedNotice; score: number };

/** Fuzzy-matches a natural-language reference against open notices, for chat-driven complete. */
export function findMatchingNotices(
  referenceTitle: string,
  notices: SerializedNotice[],
): NoticeMatchCandidate[] {
  return notices
    .map((notice) => ({ notice, score: titleSimilarity(referenceTitle, notice.title) }))
    .filter((s) => s.score > 0.25)
    .sort((a, b) => b.score - a.score);
}
