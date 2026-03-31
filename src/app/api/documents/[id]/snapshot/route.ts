import { NextRequest, NextResponse } from "next/server";
import { getDocument } from "@/lib/db/documents";
import { createSnapshot } from "@/lib/db/snapshots";

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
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
      return NextResponse.json({ error: "Document not found" }, { status: 404 });
    }

    const snapshot = createSnapshot(
      id,
      doc.content,
      doc.title,
      doc.word_count,
      type
    );

    return NextResponse.json({ snapshot }, { status: 201 });
  } catch (error) {
    console.error("Snapshot API error:", error);
    const message = error instanceof Error ? error.message : "Failed to create snapshot";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
