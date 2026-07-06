import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import type { NoticeStatus } from "@/lib/types";

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const body = await req.json();

  const existing = await prisma.notice.findUnique({ where: { id } });
  if (!existing) {
    return NextResponse.json({ error: "Notice not found" }, { status: 404 });
  }

  const { title, dueDate, status } = body as {
    title?: string;
    dueDate?: string | null;
    status?: NoticeStatus;
  };

  if (title !== undefined && (typeof title !== "string" || title.trim().length === 0)) {
    return NextResponse.json({ error: "Title is required" }, { status: 400 });
  }
  if (dueDate !== undefined && dueDate !== null && Number.isNaN(Date.parse(dueDate))) {
    return NextResponse.json({ error: "dueDate must be a valid date string" }, { status: 400 });
  }
  if (status !== undefined && status !== "open" && status !== "completed") {
    return NextResponse.json({ error: "status must be 'open' or 'completed'" }, { status: 400 });
  }

  const notice = await prisma.notice.update({
    where: { id },
    data: {
      ...(title !== undefined ? { title: title.trim() } : {}),
      ...(dueDate !== undefined ? { dueDate: dueDate ? new Date(dueDate) : null } : {}),
      ...(status !== undefined
        ? { status, completedAt: status === "completed" ? new Date() : null }
        : {}),
    },
  });

  return NextResponse.json({ notice });
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const existing = await prisma.notice.findUnique({ where: { id } });
  if (!existing) {
    return NextResponse.json({ error: "Notice not found" }, { status: 404 });
  }

  await prisma.notice.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
