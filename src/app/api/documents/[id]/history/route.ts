import { NextRequest, NextResponse } from "next/server";
import { getSnapshots } from "@/lib/db/snapshots";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const limit = Math.min(Math.max(parseInt(
      request.nextUrl.searchParams.get("limit") || "50"
    ) || 50, 1), 100);

    const snapshots = getSnapshots(id, limit);
    return NextResponse.json({ snapshots });
  } catch (error) {
    console.error("History API error:", error);
    const message = error instanceof Error ? error.message : "Failed to fetch history";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
