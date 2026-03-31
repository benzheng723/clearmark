import { NextRequest, NextResponse } from "next/server";
import { getAIClient, getScoringModel, getScoringProvider } from "@/lib/ai/client";
import { SCORING_SYSTEM_PROMPT } from "@/lib/ai/prompts";
import { getDb } from "@/lib/db/connection";
import { apiError, withApiErrorHandler, withRateLimit } from "@/lib/api-response";

export const POST = withRateLimit(withApiErrorHandler(async (request: NextRequest) => {
  let body;
  try {
    body = await request.json();
  } catch {
    return apiError("Invalid request body", 400);
  }
  const { content, contentHash } = body;

  if (!content?.trim()) {
    return apiError("No content to score", 400);
  }

  // Check cache first
  if (contentHash) {
    const db = getDb();
    const cached = db
      .prepare("SELECT score_data FROM score_cache WHERE content_hash = ?")
      .get(contentHash) as { score_data: string } | undefined;

    if (cached) {
      return NextResponse.json({
        cached: true,
        score: JSON.parse(cached.score_data),
      });
    }
  }

  const client = getAIClient(getScoringProvider());
  const model = getScoringModel();

  const response = await client.chat.completions.create({
    model,
    messages: [
      { role: "system", content: SCORING_SYSTEM_PROMPT },
      {
        role: "user",
        content: `Please analyze the following document:\n\n${content.slice(0, 8000)}`,
      },
    ],
    temperature: 0.3,
    max_tokens: 3000,
  });

  const responseText = response.choices[0]?.message?.content || "";

  // Extract JSON from response (handle markdown code blocks)
  let scoreData;
  try {
    const jsonMatch = responseText.match(/```(?:json)?\s*([\s\S]*?)```/);
    const jsonStr = jsonMatch ? jsonMatch[1].trim() : responseText.trim();
    scoreData = JSON.parse(jsonStr);
  } catch {
    return apiError("Failed to parse scoring response", 500);
  }

  // Cache the result
  if (contentHash) {
    const db = getDb();
    db.prepare(
      "INSERT OR REPLACE INTO score_cache (content_hash, score_data, created_at) VALUES (?, ?, ?)"
    ).run(contentHash, JSON.stringify(scoreData), new Date().toISOString());
  }

  return NextResponse.json({ cached: false, score: scoreData });
}));
