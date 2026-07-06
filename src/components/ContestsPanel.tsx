"use client";

import { useMemo, useState } from "react";
import {
  classifyContestTab,
  formatDuration,
  formatPastStart,
  formatStartsIn,
  type ContestTab,
} from "@/lib/contests";
import { CONTEST_PLATFORM_STYLES } from "@/lib/contestStyles";
import type { SerializedContest } from "@/lib/types";

const TABS: { key: ContestTab; label: string }[] = [
  { key: "current", label: "Current" },
  { key: "past", label: "Past" },
];

const DISPLAY_CAP = 6;

const MORE_LINKS = [
  { label: "More Codeforces contests", href: "https://codeforces.com/contests" },
  { label: "More AtCoder contests", href: "https://atcoder.jp/contests/" },
];

export function ContestsPanel({
  contests,
  onRefresh,
  refreshing,
}: {
  contests: SerializedContest[];
  onRefresh: () => void;
  refreshing: boolean;
}) {
  const [tab, setTab] = useState<ContestTab>("current");

  const grouped = useMemo(() => {
    const map: Record<ContestTab, SerializedContest[]> = { current: [], past: [] };
    for (const contest of contests) {
      map[classifyContestTab(contest)].push(contest);
    }
    map.current.sort((a, b) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime());
    map.past.sort((a, b) => new Date(b.startTime).getTime() - new Date(a.startTime).getTime());
    return map;
  }, [contests]);

  const shown = grouped[tab].slice(0, DISPLAY_CAP);

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="h-1.5 w-1.5 rounded-full bg-neon-purple shadow-[0_0_6px_1px_var(--neon-purple)]" />
          <p className="font-display text-xs uppercase tracking-widest text-neon-purple">
            Contests
          </p>
        </div>
        <button
          onClick={onRefresh}
          disabled={refreshing}
          aria-label="Refresh contests"
          className="rounded border border-white/10 px-2 py-1 text-[10px] text-muted transition hover:border-neon-purple/50 hover:text-neon-purple disabled:opacity-50"
        >
          {refreshing ? "..." : "↻ Refresh"}
        </button>
      </div>

      <div className="flex gap-1.5">
        {TABS.map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            className={`flex-1 rounded border px-2 py-1.5 text-[11px] uppercase tracking-wider transition ${
              tab === t.key
                ? "border-neon-purple/50 bg-neon-purple/10 text-neon-purple"
                : "border-white/10 text-muted hover:border-white/25 hover:text-foreground"
            }`}
          >
            {t.label}
            <span className="ml-1 opacity-60">{grouped[t.key].length}</span>
          </button>
        ))}
      </div>

      {shown.length === 0 && (
        <p className="rounded border border-white/10 bg-surface px-3 py-4 text-center text-xs text-muted">
          {tab === "current" ? "No upcoming contests." : "No past contests synced."}
        </p>
      )}

      <div className="grid grid-cols-2 gap-2.5">
        {shown.map((contest, i) => (
          <ContestCard
            key={contest.id}
            contest={contest}
            tab={tab}
            rotate={i % 2 === 0 ? "-rotate-1" : "rotate-1"}
          />
        ))}
        {MORE_LINKS.map((link, i) => (
          <MoreLinkCard
            key={link.href}
            label={link.label}
            href={link.href}
            rotate={(shown.length + i) % 2 === 0 ? "-rotate-1" : "rotate-1"}
          />
        ))}
      </div>
    </div>
  );
}

function ContestCard({
  contest,
  tab,
  rotate,
}: {
  contest: SerializedContest;
  tab: ContestTab;
  rotate: string;
}) {
  const style = CONTEST_PLATFORM_STYLES[contest.platform];

  return (
    <a
      href={contest.url}
      target="_blank"
      rel="noopener noreferrer"
      onDoubleClick={(e) => e.preventDefault()}
      className={`relative flex aspect-square flex-col justify-between rounded-sm border p-2 outline outline-1 outline-transparent transition hover:rotate-0 hover:scale-[1.03] hover:outline-white/50 ${rotate} ${style.border} ${style.bg}`}
    >
      <span
        className={`absolute bottom-1.5 right-1.5 h-2 w-2 rounded-full ${style.dot}`}
      />
      <span className={`text-[9px] uppercase tracking-wider ${style.text}`}>{style.label}</span>
      <p className="line-clamp-3 pr-1 text-xs leading-snug text-foreground">{contest.name}</p>
      <div className="flex flex-col gap-0.5">
        <p className={`text-[10px] ${style.text}`}>
          {tab === "current" ? formatStartsIn(contest.startTime) : formatPastStart(contest.startTime)}
        </p>
        <p className="text-[10px] text-muted">{formatDuration(contest.durationMinutes)}</p>
      </div>
    </a>
  );
}

function MoreLinkCard({ label, href, rotate }: { label: string; href: string; rotate: string }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className={`flex aspect-square flex-col items-center justify-center gap-2 rounded-sm border border-dashed border-white/20 p-2 text-center text-muted transition hover:rotate-0 hover:scale-[1.03] hover:border-neon-purple/50 hover:bg-neon-purple/5 hover:text-neon-purple ${rotate}`}
    >
      <span className="text-base leading-none">↗</span>
      <span className="text-[10px] leading-snug">{label}</span>
    </a>
  );
}
