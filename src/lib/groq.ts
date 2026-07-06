import Groq, { APIError } from "groq-sdk";

const GROQ_API_KEY = process.env.GROQ_API_KEY;
export const GROQ_MODEL = process.env.GROQ_MODEL ?? "llama-3.3-70b-versatile";

const client = GROQ_API_KEY ? new Groq({ apiKey: GROQ_API_KEY }) : null;

export type ToolCall = {
  function: { name: string; arguments: Record<string, unknown> };
};

export async function groqChatWithTools(params: {
  system: string;
  userText: string;
  tool: {
    name: string;
    description: string;
    parameters: Record<string, unknown>;
  };
}): Promise<ToolCall | null> {
  if (!client) {
    throw new Error("GROQ_API_KEY is not configured on the server.");
  }

  const response = await client.chat.completions.create({
    model: GROQ_MODEL,
    messages: [
      { role: "system", content: params.system },
      { role: "user", content: params.userText },
    ],
    tools: [
      {
        type: "function",
        function: {
          name: params.tool.name,
          description: params.tool.description,
          parameters: params.tool.parameters,
        },
      },
    ],
    // Force a call to this exact tool — mirrors the Gemini client's ANY +
    // allowedFunctionNames behavior so both providers are drop-in swaps.
    tool_choice: { type: "function", function: { name: params.tool.name } },
  });

  const call = response.choices[0]?.message.tool_calls?.[0];
  if (!call?.function?.name) return null;

  let args: Record<string, unknown> = {};
  try {
    args = JSON.parse(call.function.arguments || "{}");
  } catch {
    return null;
  }

  return { function: { name: call.function.name, arguments: args } };
}

function wait(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Retries up to `attempts` times, accepting the first result that passes
 * `isValid`. Groq's forced tool_choice reliably returns a tool call, but
 * argument values (dates, matched titles, etc.) can still be wrong — this
 * guards against that.
 *
 * Also handles transient API errors: a 429 (rate limit) fails fast since
 * retrying immediately just hits the same wall, while a 5xx (server
 * overload) gets a short backoff retry.
 */
export async function groqChatWithToolsRetry(
  params: Parameters<typeof groqChatWithTools>[0],
  isValid: (toolCall: ToolCall) => boolean,
  attempts = 3,
): Promise<ToolCall | null> {
  let last: ToolCall | null = null;
  for (let i = 0; i < attempts; i++) {
    try {
      last = await groqChatWithTools(params);
      if (last && isValid(last)) return last;
    } catch (err) {
      if (err instanceof APIError && err.status === 429) {
        throw err; // rate limit exhausted — retrying won't help
      }
      const isLastAttempt = i === attempts - 1;
      if (isLastAttempt) throw err;
      if (err instanceof APIError && err.status && err.status >= 500) {
        await wait(1000 * (i + 1));
        continue;
      }
      throw err;
    }
  }
  return last;
}
