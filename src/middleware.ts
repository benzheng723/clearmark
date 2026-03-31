import { NextResponse, type NextRequest } from "next/server";

const ALLOWED_HOSTNAMES = new Set(["127.0.0.1", "localhost", "::1"]);

export function middleware(request: NextRequest) {
  // Only protect write operations on API routes
  if (
    request.nextUrl.pathname.startsWith("/api/") &&
    request.method !== "GET"
  ) {
    const origin = request.headers.get("origin");
    // If Origin header is present, verify it's from localhost
    if (origin) {
      try {
        const originUrl = new URL(origin);
        if (!ALLOWED_HOSTNAMES.has(originUrl.hostname)) {
          return NextResponse.json(
            { error: "Forbidden: invalid origin" },
            { status: 403 }
          );
        }
      } catch {
        return NextResponse.json(
          { error: "Forbidden: invalid origin" },
          { status: 403 }
        );
      }
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: "/api/:path*",
};
