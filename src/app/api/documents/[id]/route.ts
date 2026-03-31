import { NextRequest, NextResponse } from "next/server";
import {
  getDocument,
  updateDocument,
  updateDocumentTags,
  deleteDocument,
} from "@/lib/db/documents";
import { apiError, withApiErrorHandler } from "@/lib/api-response";

export const GET = withApiErrorHandler(async (
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) => {
  const { id } = await params;
  const doc = getDocument(id);
  if (!doc) {
    return apiError("Document not found", 404);
  }
  return NextResponse.json({ document: doc });
});

export const PUT = withApiErrorHandler(async (
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) => {
  const { id } = await params;
  const body = await request.json();
  const doc = updateDocument(
    id,
    body.content ?? "",
    body.title ?? "",
    body.wordCount ?? 0
  );
  if (!doc) {
    return apiError("Document not found", 404);
  }
  if (body.tags !== undefined) {
    const updated = updateDocumentTags(id, body.tags);
    return NextResponse.json({ document: updated });
  }
  return NextResponse.json({ document: doc });
});

export const DELETE = withApiErrorHandler(async (
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) => {
  const { id } = await params;
  const deleted = deleteDocument(id);
  if (!deleted) {
    return apiError("Document not found", 404);
  }
  return NextResponse.json({ success: true });
});
