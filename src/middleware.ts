import { NextResponse, type NextRequest } from "next/server";

const ALLOWED_HOSTNAMES = new Set(["127.0.0.1", "localhost", "::1"]);

function isAllowedOrigin(headerValue: string): boolean {
  try {
    const url = new URL(headerValue);
    return ALLOWED_HOSTNAMES.has(url.hostname);
  } catch {
    return false;
  }
}

export function middleware(request: NextRequest) {
  // Only protect write operations on API routes
  if (
    request.nextUrl.pathname.startsWith("/api/") &&
    request.method !== "GET"
  ) {
    const origin = request.headers.get("origin");
    if (origin) {
      // Origin present — verify hostname (any port accepted for localhost)
      if (!isAllowedOrigin(origin)) {
        return NextResponse.json(
          { error: "Forbidden: invalid origin" },
          { status: 403 }
        );
      }
    } else {
      // Origin missing — fall back to Referer check
      const referer = request.headers.get("referer");
      if (referer && !isAllowedOrigin(referer)) {
        return NextResponse.json(
          { error: "Forbidden: invalid origin" },
          { status: 403 }
        );
      }
      // Both missing: allow (same-origin requests may omit both headers)
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: "/api/:path*",
};
