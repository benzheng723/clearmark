import { NextRequest, NextResponse } from "next/server";
import { getAIClient, getScoringModel, getScoringProvider } from "@/lib/ai/client";
import { KNOWLEDGE_SYSTEM_PROMPT } from "@/lib/ai/prompts";
import { apiError, withApiErrorHandler, withRateLimit } from "@/lib/api-response";

export const POST = withRateLimit(withApiErrorHandler(async (request: NextRequest) => {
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
}));
