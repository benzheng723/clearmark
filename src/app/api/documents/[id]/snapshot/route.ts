import { NextRequest, NextResponse } from "next/server";
import { getDocument } from "@/lib/db/documents";
import { createSnapshot } from "@/lib/db/snapshots";
import { apiError, withApiErrorHandler } from "@/lib/api-response";

export const POST = withApiErrorHandler(async (
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) => {
  const { id } = await params;

  let type: "auto" | "manual" = "auto";
  try {
    const body = await request.json();
    if (body.type === "manual") type = "manual";
  } catch {
    // No body is fine, default to auto
  }

  const doc = getDocument(id);
  if (!doc) {
    return apiError("Document not found", 404);
  }

  const snapshot = createSnapshot(
    id,
    doc.content,
    doc.title,
    doc.word_count,
    type
  );

  return NextResponse.json({ snapshot }, { status: 201 });
});
