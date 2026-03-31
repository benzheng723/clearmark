import { NextRequest, NextResponse } from "next/server";
import { ingestFromPipeline } from "@/lib/pipelines/ingest";

export async function POST(request: NextRequest) {
  try {
    let body;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
    }

    const { source, config } = body;

    if (!source || !["arxiv", "rss", "github"].includes(source)) {
      return NextResponse.json(
        { error: "Invalid source. Must be: arxiv, rss, or github" },
        { status: 400 }
      );
    }

    const result = await ingestFromPipeline(source, config || {});
    return NextResponse.json({ result });
  } catch (error) {
    console.error("Knowledge ingest error:", error);
    const message = error instanceof Error ? error.message : "Ingest failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
