import { NextRequest, NextResponse } from "next/server";
import {
  createDocument,
  getLatestDocument,
  listDocuments,
} from "@/lib/db/documents";

export async function GET(request: NextRequest) {
  try {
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
  } catch (error) {
    console.error("GET /api/documents error:", error);
    return NextResponse.json(
      { error: "Failed to fetch documents" },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    let body;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
    }
    const doc = createDocument(body.title || "", body.content || "", body.tags || "");
    return NextResponse.json({ document: doc }, { status: 201 });
  } catch (error) {
    console.error("POST /api/documents error:", error);
    return NextResponse.json(
      { error: "Failed to create document" },
      { status: 500 }
    );
  }
}
