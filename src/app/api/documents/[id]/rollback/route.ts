import { NextRequest, NextResponse } from "next/server";
import { getDocument, updateDocument } from "@/lib/db/documents";
import { getSnapshot, createSnapshot } from "@/lib/db/snapshots";
import { countWords } from "@/lib/utils";

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;

    let body;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
    }

    const { snapshotId } = body;
    if (!snapshotId) {
      return NextResponse.json({ error: "snapshotId is required" }, { status: 400 });
    }

    const doc = getDocument(id);
    if (!doc) {
      return NextResponse.json({ error: "Document not found" }, { status: 404 });
    }

    const snapshot = getSnapshot(snapshotId);
    if (!snapshot || snapshot.document_id !== id) {
      return NextResponse.json({ error: "Snapshot not found" }, { status: 404 });
    }

    // Save current state as a snapshot before rollback
    createSnapshot(id, doc.content, doc.title, doc.word_count, "auto");

    // Rollback: update document with snapshot content
    const wordCount = countWords(snapshot.content);
    const updated = updateDocument(id, snapshot.content, snapshot.title, wordCount);

    return NextResponse.json({ document: updated });
  } catch (error) {
    console.error("Rollback API error:", error);
    const message = error instanceof Error ? error.message : "Rollback failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
