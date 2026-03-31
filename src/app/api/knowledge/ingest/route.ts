import { NextRequest, NextResponse } from "next/server";
import { ingestFromPipeline } from "@/lib/pipelines/ingest";
import { apiError, withApiErrorHandler } from "@/lib/api-response";

export const POST = withApiErrorHandler(async (request: NextRequest) => {
  let body;
  try {
    body = await request.json();
  } catch {
    return apiError("Invalid request body", 400);
  }

  const { source, config } = body;

  if (!source || !["arxiv", "rss", "github"].includes(source)) {
    return apiError("Invalid source. Must be: arxiv, rss, or github", 400);
  }

  const result = await ingestFromPipeline(source, config || {});
  return NextResponse.json({ result });
});
