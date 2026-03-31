import { NextRequest } from "next/server";
import { getAIClient, getCompletionModel, getCompletionProvider } from "@/lib/ai/client";
import { COMPLETION_SYSTEM_PROMPT, buildCompletionPrompt } from "@/lib/ai/prompts";
import { createSSEStream } from "@/lib/ai/stream";
import { apiError } from "@/lib/api-response";

export async function POST(request: NextRequest) {
  try {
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
  } catch (error) {
    console.error("AI completion error:", error);
    const errMsg = error instanceof Error ? error.message : String(error);

    if (errMsg.includes("401") || errMsg.includes("Incorrect API key") || errMsg.includes("Unauthorized")) {
      return apiError("AI provider authentication failed. Please check your API key in Settings.", 401, {
        code: "AI_AUTH_FAILED",
      });
    }
    if (errMsg.includes("429") || errMsg.includes("rate limit")) {
      return apiError("Rate limit exceeded. Please try again later.", 429, { code: "AI_RATE_LIMITED" });
    }

    return apiError(error instanceof Error ? error.message : "AI completion failed", 500);
  }
}
