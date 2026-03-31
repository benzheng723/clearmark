import { NextRequest, NextResponse } from "next/server";
import { getDocument, updateDocument } from "@/lib/db/documents";
import { getSnapshot, createSnapshot } from "@/lib/db/snapshots";
import { countWords } from "@/lib/utils";
import { apiError, withApiErrorHandler } from "@/lib/api-response";

export const PUT = withApiErrorHandler(async (
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) => {
  let body;
  try {
    body = await request.json();
  } catch {
    return apiError("Invalid request body", 400);
  }

  const { id } = await params;
  const { snapshotId } = body;
  if (!snapshotId) {
    return apiError("snapshotId is required", 400);
  }

  const doc = getDocument(id);
  if (!doc) {
    return apiError("Document not found", 404);
  }

  const snapshot = getSnapshot(snapshotId);
  if (!snapshot || snapshot.document_id !== id) {
    return apiError("Snapshot not found", 404);
  }

  // Save current state as a snapshot before rollback
  createSnapshot(id, doc.content, doc.title, doc.word_count, "auto");

  // Rollback: update document with snapshot content
  const wordCount = countWords(snapshot.content);
  const updated = updateDocument(id, snapshot.content, snapshot.title, wordCount);

  return NextResponse.json({ document: updated });
});
