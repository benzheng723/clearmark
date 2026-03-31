import { NextRequest, NextResponse } from "next/server";
import { getAIClient, getScoringModel, getScoringProvider } from "@/lib/ai/client";
import { COPILOT_SYSTEM_PROMPT, buildCopilotPrompt } from "@/lib/ai/prompts";
import type { CopilotApiIssue, CopilotIssueType } from "@/types/copilot";
import { apiError } from "@/lib/api-response";

const VALID_TYPES: CopilotIssueType[] = ["expression", "structure", "content", "logic"];

/**
 * Try to find originalText near the specified range.
 * Returns corrected { from, to } or null if not found.
 */
function findOriginalText(
  paragraphText: string,
  originalText: string,
  hintFrom: number,
  searchWindow: number = 10
): { from: number; to: number } | null {
  // First try exact range
  const exactSlice = paragraphText.slice(hintFrom, hintFrom + originalText.length);
  if (exactSlice === originalText) {
    return { from: hintFrom, to: hintFrom + originalText.length };
  }

  // Search in a window around the hint position
  const searchStart = Math.max(0, hintFrom - searchWindow);
  const searchEnd = Math.min(paragraphText.length, hintFrom + searchWindow);
  const searchRegion = paragraphText.slice(searchStart, searchEnd + originalText.length);
  const idx = searchRegion.indexOf(originalText);
  if (idx !== -1) {
    const correctedFrom = searchStart + idx;
    return { from: correctedFrom, to: correctedFrom + originalText.length };
  }

  return null;
}

function validateAndFixIssue(
  issue: CopilotApiIssue,
  paragraphText: string
): CopilotApiIssue | null {
  if (!VALID_TYPES.includes(issue.type)) return null;
  if (issue.severity !== "suggestion" && issue.severity !== "warning") return null;
  if (!issue.originalText || !issue.suggestion || !issue.explanation) return null;
  if (typeof issue.range?.from !== "number" || typeof issue.range?.to !== "number") return null;

  // Try to find and fix the text position
  const corrected = findOriginalText(paragraphText, issue.originalText, issue.range.from);
  if (!corrected) return null;
  if (corrected.from < 0 || corrected.to > paragraphText.length) return null;

  return {
    ...issue,
    range: corrected,
  };
}

export async function POST(request: NextRequest) {
  try {
    let body;
    try {
      body = await request.json();
    } catch {
      return apiError("Invalid request body", 400);
    }

    const { paragraphText, contextBefore, contextAfter } = body;

    if (!paragraphText?.trim() || paragraphText.trim().length < 5) {
      return apiError("Paragraph text too short", 400);
    }

    const client = getAIClient(getScoringProvider());
    const model = getScoringModel();

    const response = await client.chat.completions.create({
      model,
      messages: [
        { role: "system", content: COPILOT_SYSTEM_PROMPT },
        {
          role: "user",
          content: buildCopilotPrompt(
            paragraphText,
            contextBefore || "",
            contextAfter || ""
          ),
        },
      ],
      temperature: 0.3,
      max_tokens: 2000,
    });

    const responseText = response.choices[0]?.message?.content || "";

    let result;
    try {
      const jsonMatch = responseText.match(/```(?:json)?\s*([\s\S]*?)```/);
      const jsonStr = jsonMatch ? jsonMatch[1].trim() : responseText.trim();
      result = JSON.parse(jsonStr);
    } catch {
      return apiError("Failed to parse copilot response", 500);
    }

    const rawIssues: CopilotApiIssue[] = Array.isArray(result.issues)
      ? result.issues
      : [];

    // Validate and auto-correct character offsets
    const issues: CopilotApiIssue[] = [];
    for (const issue of rawIssues) {
      const fixed = validateAndFixIssue(issue, paragraphText);
      if (fixed) {
        const wasAdjusted = fixed.range.from !== issue.range.from || fixed.range.to !== issue.range.to;
        console.log(`[Copilot]   ${fixed.type} [${fixed.range.from}-${fixed.range.to}]${wasAdjusted ? " (adjusted)" : ""} "${fixed.originalText.slice(0, 30)}"`);
        issues.push(fixed);
      } else {
        console.log(`[Copilot]   DROPPED ${issue.type} - originalText not found: "${issue.originalText?.slice(0, 30)}"`);
      }
    }

    console.log(`[Copilot] Result: ${rawIssues.length} raw -> ${issues.length} valid`);

    return NextResponse.json({ issues });
  } catch (error) {
    console.error("Copilot API error:", error);
    const errMsg = error instanceof Error ? error.message : String(error);

    if (errMsg.includes("401") || errMsg.includes("Incorrect API key") || errMsg.includes("Unauthorized")) {
      return apiError("AI provider authentication failed. Please check your API key in Settings.", 401, {
        code: "AI_AUTH_FAILED",
      });
    }
    if (errMsg.includes("429") || errMsg.includes("rate limit")) {
      return apiError("Rate limit exceeded. Please try again later.", 429, { code: "AI_RATE_LIMITED" });
    }

    return apiError(error instanceof Error ? error.message : "Analysis failed", 500);
  }
}
