import { NextRequest, NextResponse } from "next/server";
import { groqChatWithToolsRetry } from "@/lib/groq";
import { EVENT_CATEGORIES } from "@/lib/eventStyles";
import type { EventCategory } from "@/lib/types";

function isValidCategory(value: unknown): value is EventCategory {
  return typeof value === "string" && EVENT_CATEGORIES.includes(value as EventCategory);
}

export async function POST(req: NextRequest) {
  const body = await req.json();
  const title = typeof body?.title === "string" ? body.title.trim() : "";
  if (!title) {
    return NextResponse.json({ error: "title is required" }, { status: 400 });
  }

  const requestParams = {
    system: `You categorize a personal-scheduler event into one bucket based on its title.

Buckets and guidance:
- fitness: gym, workout, run, yoga, sports
- work: meetings, calls, standups, syncs, deadlines, job tasks
- social: dinner, party, drinks, hangout, catching up with friends/family
- personal: appointments (doctor, dentist), personal admin, self-care
- errand: groceries, pickups, dry cleaning, errands around town
- other: anything that doesn't clearly fit the above

Call classify_category with a single field named category, set to one of: fitness, work, social, personal, errand, other. Example: for the title "Team standup", call classify_category with category="work".`,
    userText: title,
    tool: {
      name: "classify_category",
      description:
        "Classify an event title into one of the fixed category buckets. Takes exactly one argument: category (string enum).",
      parameters: {
        type: "object",
        properties: {
          category: {
            type: "string",
            enum: EVENT_CATEGORIES,
            description: "The best-fit category bucket for the event title.",
          },
        },
        required: ["category"],
      },
    },
  };

  let toolCall;
  try {
    toolCall = await groqChatWithToolsRetry(requestParams, (call) =>
      isValidCategory(call.function.arguments.category),
    );
  } catch (err) {
    return NextResponse.json(
      {
        error: "Could not reach the Groq API.",
        detail: err instanceof Error ? err.message : String(err),
      },
      { status: 502 },
    );
  }

  const category = toolCall?.function.arguments.category as EventCategory | undefined;
  if (!category || !EVENT_CATEGORIES.includes(category)) {
    return NextResponse.json(
      { error: "Could not classify a category for that title." },
      { status: 422 },
    );
  }

  return NextResponse.json({ category });
}
