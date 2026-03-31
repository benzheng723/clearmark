import { NextRequest } from "next/server";
import { getAIClient, getCompletionModel, getCompletionProvider } from "@/lib/ai/client";
import { COMPLETION_SYSTEM_PROMPT, buildCompletionPrompt } from "@/lib/ai/prompts";
import { createSSEStream } from "@/lib/ai/stream";
import { apiError, withApiErrorHandler, withRateLimit } from "@/lib/api-response";

export const POST = withRateLimit(withApiErrorHandler(async (request: NextRequest) => {
  let body;
  try {
    body = await request.json();
  } catch {
    return apiError("Invalid request body", 400);
  }
  const { contextBefore, contextAfter } = body;

  if (!contextBefore?.trim()) {
    return apiError("No context provided", 400);
  }

  const client = getAIClient(getCompletionProvider());
  const model = getCompletionModel();

  const stream = await client.chat.completions.create({
    model,
    messages: [
      { role: "system", content: COMPLETION_SYSTEM_PROMPT },
      {
        role: "user",
        content: buildCompletionPrompt(
          contextBefore.slice(-2000),
          (contextAfter || "").slice(0, 500)
        ),
      },
    ],
    stream: true,
    max_tokens: 200,
    temperature: 0.7,
  });

  const sseStream = createSSEStream(stream);

  return new Response(sseStream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
    },
  });
}));
