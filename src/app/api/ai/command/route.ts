import { NextRequest } from "next/server";
import { getAIClient, getCompletionModel, getCompletionProvider } from "@/lib/ai/client";
import { buildCommandPrompt, type SlashCommandType } from "@/lib/ai/prompts";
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
    const { command, selection, fullContent } = body;

    if (!command) {
      return apiError("No command specified", 400);
    }

    const validCommands = [
      "expand",
      "simplify",
      "restructure",
      "example",
      "checklist",
      "ai-review",
    ];
    if (!validCommands.includes(command)) {
      return apiError(`Invalid command: ${command}`, 400);
    }

    const client = getAIClient(getCompletionProvider());
    const model = getCompletionModel();

    const prompt = buildCommandPrompt(
      command as SlashCommandType,
      selection || "",
      fullContent || ""
    );

    const stream = await client.chat.completions.create({
      model,
      messages: [
        {
          role: "system",
          content:
            "You are a helpful writing assistant. Follow the instructions precisely. Match the language of the input text (Chinese or English).",
        },
        { role: "user", content: prompt },
      ],
      stream: true,
      max_tokens: 2000,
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
    console.error("AI command error:", error);
    const errMsg = error instanceof Error ? error.message : String(error);

    if (errMsg.includes("401") || errMsg.includes("Incorrect API key") || errMsg.includes("Unauthorized")) {
      return apiError("AI provider authentication failed. Please check your API key in Settings.", 401, {
        code: "AI_AUTH_FAILED",
      });
    }
    if (errMsg.includes("429") || errMsg.includes("rate limit")) {
      return apiError("Rate limit exceeded. Please try again later.", 429, { code: "AI_RATE_LIMITED" });
    }

    return apiError(error instanceof Error ? error.message : "Command failed", 500);
  }
}
