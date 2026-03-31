import { NextRequest, NextResponse } from "next/server";
import { getSnapshots } from "@/lib/db/snapshots";
import { withApiErrorHandler } from "@/lib/api-response";

export const GET = withApiErrorHandler(async (
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) => {
  const { id } = await params;
  const limit = Math.min(Math.max(parseInt(
    request.nextUrl.searchParams.get("limit") || "50"
  ) || 50, 1), 100);

  const snapshots = getSnapshots(id, limit);
  return NextResponse.json({ snapshots });
});
