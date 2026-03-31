import { NextRequest, NextResponse } from "next/server";
import {
  searchKnowledgeBySimilarity,
  listKnowledgeItems,
} from "@/lib/db/knowledge";
import { withApiErrorHandler } from "@/lib/api-response";

export const GET = withApiErrorHandler(async (request: NextRequest) => {
  const searchParams = request.nextUrl.searchParams;
  const q = searchParams.get("q");
  const sourceType = searchParams.get("source_type");
  const limit = Math.min(Math.max(parseInt(searchParams.get("limit") || "20") || 20, 1), 100);

  if (q?.trim()) {
    const items = await searchKnowledgeBySimilarity(q.trim(), limit);
    return NextResponse.json({ items });
  }

  const result = listKnowledgeItems({
    source_type: sourceType || undefined,
    limit,
  });

  return NextResponse.json({ items: result.items, total: result.total });
});
