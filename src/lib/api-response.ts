import { NextResponse } from "next/server";
import { createRateLimiter } from "./rate-limiter";

/**
 * Standard API response helpers for consistent error handling across endpoints.
 */

export function apiSuccess<T extends Record<string, unknown>>(
  data: T,
  status: number = 200
): NextResponse {
  return NextResponse.json(data, { status });
}

export function apiError(
  message: string,
  status: number = 500,
  details?: Record<string, unknown>
): NextResponse {
  const body: Record<string, unknown> = { error: message };
  if (details) {
    body.details = details;
  }
  return NextResponse.json(body, { status });
}

// Default rate limiter: 30 requests per 60 seconds
const defaultRateLimiter = createRateLimiter(30, 60_000);

/**
 * Extracts a client identifier from the request for rate limiting.
 */
function getClientKey(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    return forwarded.split(",")[0].trim();
  }
  return "anonymous";
}

/**
 * Higher-order function that applies rate limiting to an API handler.
 * Returns 429 if the client exceeds the configured request limit.
 * Supports route handlers with additional arguments (e.g. { params }).
 */
export function withRateLimit(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  handler: (...args: any[]) => Promise<Response>,
  rateLimiter = defaultRateLimiter
) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return async (...args: any[]): Promise<Response> => {
    const request = args[0] as Request;
    const clientKey = getClientKey(request);
    const result = rateLimiter.checkLimit(clientKey);

    if (!result.allowed) {
      return apiError("Too many requests. Please try again later.", 429, {
        code: "RATE_LIMITED",
        retryAfterMs: result.retryAfterMs,
      });
    }

    return handler(...args);
  };
}

/**
 * Wraps an async handler with consistent error handling.
 * Catches AI provider errors (401/403) and returns structured responses.
 * Supports route handlers with additional arguments (e.g. { params }).
 */
export function withApiErrorHandler(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  handler: (...args: any[]) => Promise<Response>
) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return async (...args: any[]): Promise<Response> => {
    try {
      return await handler(...args);
    } catch (error) {
      console.error("API error:", error);

      // Check for AI provider authentication errors
      const errMsg = error instanceof Error ? error.message : String(error);

      if (errMsg.includes("401") || errMsg.includes("Incorrect API key") || errMsg.includes("Unauthorized")) {
        return apiError("AI provider authentication failed. Please check your API key in Settings.", 401, {
          code: "AI_AUTH_FAILED",
          hint: "Go to Settings to update your API key",
        });
      }

      if (errMsg.includes("403") || errMsg.includes("Forbidden")) {
        return apiError("AI provider access denied. Your API key may lack permissions.", 403, {
          code: "AI_FORBIDDEN",
          hint: "Check your API key permissions with the provider",
        });
      }

      if (errMsg.includes("429") || errMsg.includes("rate limit") || errMsg.includes("Rate limit")) {
        return apiError("AI provider rate limit exceeded. Please try again later.", 429, {
          code: "AI_RATE_LIMITED",
          hint: "Wait a moment and try again",
        });
      }

      // P1-3: Do NOT leak internal error messages to the client.
      // The full error is already logged via console.error above.
      return apiError("Internal server error", 500);
    }
  };
}
