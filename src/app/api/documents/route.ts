import { NextRequest, NextResponse } from "next/server";
import {
  createDocument,
  getLatestDocument,
  listDocuments,
} from "@/lib/db/documents";
import { apiError, withApiErrorHandler } from "@/lib/api-response";

export const GET = withApiErrorHandler(async (request: NextRequest) => {
  const searchParams = request.nextUrl.searchParams;
  const latest = searchParams.get("latest");

  if (latest === "true") {
    const doc = getLatestDocument();
    return NextResponse.json({ document: doc || null });
  }

  const limit = Math.min(Math.max(parseInt(searchParams.get("limit") || "20") || 20, 1), 100);
  const offset = Math.max(parseInt(searchParams.get("offset") || "0") || 0, 0);
  const search = searchParams.get("search") || undefined;
  const tag = searchParams.get("tag") || undefined;
  const result = listDocuments(limit, offset, { search, tag });
  return NextResponse.json(result);
});

export const POST = withApiErrorHandler(async (request: NextRequest) => {
  let body;
  try {
    body = await request.json();
  } catch {
    return apiError("Invalid request body", 400);
  }
  const doc = createDocument(body.title || "", body.content || "", body.tags || "");
  return NextResponse.json({ document: doc }, { status: 201 });
});
