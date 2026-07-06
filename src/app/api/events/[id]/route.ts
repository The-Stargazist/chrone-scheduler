import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { validateEventInput } from "@/lib/validateEvent";
import { applyMoves, checkClash, type ClashResolutionType } from "@/lib/clashService";

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const body = await req.json();
  const parsed = validateEventInput(body);
  if (typeof parsed === "string") {
    return NextResponse.json({ error: parsed }, { status: 400 });
  }

  const existing = await prisma.event.findUnique({ where: { id } });
  if (!existing) {
    return NextResponse.json({ error: "Event not found" }, { status: 404 });
  }

  const resolution = (body as { resolution?: ClashResolutionType }).resolution;
  const candidate = {
    startTime: new Date(parsed.startTime),
    endTime: new Date(parsed.endTime),
  };

  const result = await checkClash(candidate, id, resolution);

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

  const event = await prisma.event.update({
    where: { id },
    data: {
      title: parsed.title,
      category: parsed.category,
      startTime: result.finalRange.startTime,
      endTime: result.finalRange.endTime,
      ...(parsed.recurrenceRule !== undefined ? { recurrenceRule: parsed.recurrenceRule } : {}),
      ...(parsed.isCancelled !== undefined ? { isCancelled: parsed.isCancelled } : {}),
    },
  });

  return NextResponse.json({ event, movedEvents });
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const existing = await prisma.event.findUnique({ where: { id } });
  if (!existing) {
    return NextResponse.json({ error: "Event not found" }, { status: 404 });
  }

  await prisma.event.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
