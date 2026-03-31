import { NextRequest, NextResponse } from "next/server";
import { getAIClient, getScoringModel, getScoringProvider } from "@/lib/ai/client";
import { KNOWLEDGE_SYSTEM_PROMPT } from "@/lib/ai/prompts";
import { apiError } from "@/lib/api-response";

export async function POST(request: NextRequest) {
  try {
    let body;
    try {
      body = await request.json();
    } catch {
      return apiError("Invalid request body", 400);
    }
    const { content } = body;

    if (!content?.trim()) {
      return apiError("No content to analyze", 400);
    }

    const client = getAIClient(getScoringProvider());
    const model = getScoringModel();

    const response = await client.chat.completions.create({
      model,
      messages: [
        { role: "system", content: KNOWLEDGE_SYSTEM_PROMPT },
        {
          role: "user",
          content: `Discover relevant knowledge insights for this document:\n\n${content.slice(0, 8000)}`,
        },
      ],
      temperature: 0.4,
      max_tokens: 3000,
    });

    const responseText = response.choices[0]?.message?.content || "";

    let result;
    try {
      const jsonMatch = responseText.match(/```(?:json)?\s*([\s\S]*?)```/);
      const jsonStr = jsonMatch ? jsonMatch[1].trim() : responseText.trim();
      result = JSON.parse(jsonStr);
    } catch {
      return apiError("Failed to parse knowledge response", 500);
    }

    return NextResponse.json({ result });
  } catch (error) {
    console.error("Knowledge API error:", error);
    const errMsg = error instanceof Error ? error.message : String(error);

    if (errMsg.includes("401") || errMsg.includes("Incorrect API key") || errMsg.includes("Unauthorized")) {
      return apiError("AI provider authentication failed. Please check your API key in Settings.", 401, {
        code: "AI_AUTH_FAILED",
      });
    }
    if (errMsg.includes("429") || errMsg.includes("rate limit")) {
      return apiError("Rate limit exceeded. Please try again later.", 429, { code: "AI_RATE_LIMITED" });
    }

    return apiError(error instanceof Error ? error.message : "Knowledge discovery failed", 500);
  }
}
