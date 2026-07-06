import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { syncContests } from "@/lib/contestSync";

const STALE_MS = 60 * 60 * 1000; // resync at most once an hour on page load

export async function GET(req: NextRequest) {
  const forceRefresh = req.nextUrl.searchParams.get("refresh") === "1";

  const latest = await prisma.contest.findFirst({ orderBy: { lastSyncedAt: "desc" } });
  const isStale = !latest || Date.now() - latest.lastSyncedAt.getTime() > STALE_MS;

  let syncErrors: string[] = [];
  if (forceRefresh || isStale) {
    const result = await syncContests();
    syncErrors = result.errors;
  }

  const contests = await prisma.contest.findMany({ orderBy: { startTime: "asc" } });
  return NextResponse.json({ contests, syncErrors });
}
