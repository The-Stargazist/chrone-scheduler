import { prisma } from "./prisma";
import type { ContestPlatform } from "./types";

const CODEFORCES_API_URL = "https://codeforces.com/api/contest.list";
const ATCODER_CONTESTS_URL = "https://atcoder.jp/contests/";

type FetchedContest = {
  id: string;
  platform: ContestPlatform;
  name: string;
  url: string;
  startTime: Date;
  durationMinutes: number;
};

type CodeforcesContest = {
  id: number;
  name: string;
  phase: string;
  startTimeSeconds?: number;
  durationSeconds?: number;
};

async function fetchCodeforcesContests(): Promise<FetchedContest[]> {
  const res = await fetch(CODEFORCES_API_URL);
  if (!res.ok) throw new Error(`Codeforces API returned ${res.status}`);
  const data = (await res.json()) as { status: string; result?: CodeforcesContest[] };
  if (data.status !== "OK" || !data.result) {
    throw new Error("Codeforces API returned a non-OK response");
  }

  return data.result
    .filter((c) => c.phase === "BEFORE" && c.startTimeSeconds && c.durationSeconds)
    .map((c) => ({
      id: `codeforces:${c.id}`,
      platform: "codeforces" as const,
      name: c.name,
      url: `https://codeforces.com/contest/${c.id}`,
      startTime: new Date(c.startTimeSeconds! * 1000),
      durationMinutes: Math.round(c.durationSeconds! / 60),
    }));
}

/**
 * The AtCoder Problems JSON API (kenkoooo.com) returns a blanket 403 from
 * this environment (AWS API Gateway ForbiddenException on every path, not
 * just this one — looks like a WAF rule against datacenter IP ranges), so
 * we scrape the official atcoder.jp/contests page instead, per the
 * documented fallback. It's plain server-rendered HTML, no JS needed.
 */
const ATCODER_ROW_PATTERN =
  /<time class='fixtime fixtime-full'>([\d-]+) ([\d:]+)([+-]\d{4})<\/time>[\s\S]*?<a href="\/contests\/([a-zA-Z0-9_-]+)">([^<]+)<\/a>[\s\S]*?<td class="text-center">(\d+):(\d+)<\/td>/g;

async function fetchAtCoderContests(): Promise<FetchedContest[]> {
  const res = await fetch(ATCODER_CONTESTS_URL);
  if (!res.ok) throw new Error(`atcoder.jp returned ${res.status}`);
  const html = await res.text();

  const upcomingSection = html
    .split('id="contest-table-upcoming"')[1]
    ?.split('id="contest-table-recent"')[0];
  if (!upcomingSection) {
    throw new Error("Could not locate the upcoming-contests table in atcoder.jp/contests");
  }

  const contests: FetchedContest[] = [];
  ATCODER_ROW_PATTERN.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = ATCODER_ROW_PATTERN.exec(upcomingSection))) {
    const [, datePart, timePart, tzOffset, slug, name, durHours, durMinutes] = match;
    // "2026-07-04 21:00:00+0900" -> "2026-07-04T21:00:00+09:00"
    const iso = `${datePart}T${timePart}${tzOffset.slice(0, 3)}:${tzOffset.slice(3)}`;
    const startTime = new Date(iso);
    if (Number.isNaN(startTime.getTime())) continue;

    contests.push({
      id: `atcoder:${slug}`,
      platform: "atcoder",
      name: name.trim(),
      url: `https://atcoder.jp/contests/${slug}`,
      startTime,
      durationMinutes: Number(durHours) * 60 + Number(durMinutes),
    });
  }
  return contests;
}

export async function syncContests(): Promise<{ ok: boolean; errors: string[] }> {
  const errors: string[] = [];
  const fetched: FetchedContest[] = [];

  const [cf, ac] = await Promise.allSettled([fetchCodeforcesContests(), fetchAtCoderContests()]);
  if (cf.status === "fulfilled") fetched.push(...cf.value);
  else errors.push(`Codeforces: ${cf.reason instanceof Error ? cf.reason.message : String(cf.reason)}`);
  if (ac.status === "fulfilled") fetched.push(...ac.value);
  else errors.push(`AtCoder: ${ac.reason instanceof Error ? ac.reason.message : String(ac.reason)}`);

  const now = new Date();
  for (const contest of fetched) {
    await prisma.contest.upsert({
      where: { id: contest.id },
      create: { ...contest, lastSyncedAt: now },
      update: {
        name: contest.name,
        url: contest.url,
        startTime: contest.startTime,
        durationMinutes: contest.durationMinutes,
        lastSyncedAt: now,
      },
    });
  }

  return { ok: errors.length === 0, errors };
}
