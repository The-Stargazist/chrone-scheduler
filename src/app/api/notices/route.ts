import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { validateNoticeInput } from "@/lib/validateNotice";

export async function GET() {
  const notices = await prisma.notice.findMany({
    orderBy: [{ dueDate: "asc" }, { createdAt: "asc" }],
  });
  return NextResponse.json({ notices });
}

export async function POST(req: NextRequest) {
  const body = await req.json();
  const parsed = validateNoticeInput(body);
  if (typeof parsed === "string") {
    return NextResponse.json({ error: parsed }, { status: 400 });
  }

  const notice = await prisma.notice.create({
    data: {
      title: parsed.title,
      dueDate: parsed.dueDate ? new Date(parsed.dueDate) : null,
    },
  });

  return NextResponse.json({ notice }, { status: 201 });
}
