import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { validateEventInput } from "@/lib/validateEvent";
import { applyMoves, checkClash, type ClashResolutionType } from "@/lib/clashService";

export async function GET() {
  const events = await prisma.event.findMany({
    orderBy: { startTime: "asc" },
  });
  return NextResponse.json({ events });
}

export async function POST(req: NextRequest) {
  const body = await req.json();
  const parsed = validateEventInput(body);
  if (typeof parsed === "string") {
    return NextResponse.json({ error: parsed }, { status: 400 });
  }

  const resolution = (body as { resolution?: ClashResolutionType }).resolution;
  const candidate = {
    startTime: new Date(parsed.startTime),
    endTime: new Date(parsed.endTime),
  };

  const result = await checkClash(candidate, undefined, resolution);

  if (result.status === "conflict") {
    return NextResponse.json(
      {
        conflict: true,
        conflicts: result.conflicts,
        suggestions: result.suggestions,
      },
      { status: 409 },
    );
  }

  const movedEvents = await applyMoves(result.moves);

  const event = await prisma.event.create({
    data: {
      title: parsed.title,
      category: parsed.category,
      startTime: result.finalRange.startTime,
      endTime: result.finalRange.endTime,
      ...(parsed.recurrenceRule !== undefined ? { recurrenceRule: parsed.recurrenceRule } : {}),
      ...(parsed.recurrenceParentId !== undefined ? { recurrenceParentId: parsed.recurrenceParentId } : {}),
      ...(parsed.exceptionDate !== undefined ? { exceptionDate: new Date(parsed.exceptionDate!) } : {}),
      ...(parsed.isCancelled !== undefined ? { isCancelled: parsed.isCancelled } : {}),
    },
  });

  return NextResponse.json({ event, movedEvents }, { status: 201 });
}
