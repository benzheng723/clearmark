import { describe, it, expect, vi } from "vitest";

// Mock NextResponse since we're in Node environment
vi.mock("next/server", () => ({
  NextResponse: {
    json: (body: unknown, opts?: { status?: number }) => ({
      body,
      status: opts?.status ?? 200,
      json: () => Promise.resolve(body),
    }),
  },
}));

import { apiSuccess, apiError, withApiErrorHandler } from "./api-response";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type MockResponse = { body: any; status: number };

describe("apiSuccess", () => {
  it("returns data with 200 status by default", () => {
    const res = apiSuccess({ message: "ok" }) as unknown as MockResponse;
    expect(res.body).toEqual({ message: "ok" });
    expect(res.status).toBe(200);
  });

  it("accepts custom status code", () => {
    const res = apiSuccess({ id: "123" }, 201) as unknown as MockResponse;
    expect(res.body).toEqual({ id: "123" });
    expect(res.status).toBe(201);
  });
});

describe("apiError", () => {
  it("returns error message with 500 status by default", () => {
    const res = apiError("Something went wrong") as unknown as MockResponse;
    expect(res.body).toEqual({ error: "Something went wrong" });
    expect(res.status).toBe(500);
  });

  it("accepts custom status code", () => {
    const res = apiError("Not found", 404) as unknown as MockResponse;
    expect(res.body).toEqual({ error: "Not found" });
    expect(res.status).toBe(404);
  });

  it("includes details when provided", () => {
    const res = apiError("Auth failed", 401, {
      code: "AUTH_ERROR",
      hint: "Check credentials",
    }) as unknown as MockResponse;
    expect(res.body).toEqual({
      error: "Auth failed",
      details: { code: "AUTH_ERROR", hint: "Check credentials" },
    });
  });
});

describe("withApiErrorHandler", () => {
  it("passes through successful responses", async () => {
    const handler = vi.fn().mockResolvedValue(apiSuccess({ ok: true }));
    const wrapped = withApiErrorHandler(handler);
    const req = new Request("http://localhost/api/test");

    const res = (await wrapped(req)) as unknown as MockResponse;
    expect(res.body).toEqual({ ok: true });
    expect(handler).toHaveBeenCalledWith(req);
  });

  it("catches and returns 401 for authentication errors", async () => {
    const handler = vi
      .fn()
      .mockRejectedValue(new Error("401 Unauthorized - Incorrect API key"));
    const wrapped = withApiErrorHandler(handler);
    const req = new Request("http://localhost/api/test");

    const res = (await wrapped(req)) as unknown as MockResponse;
    expect(res.status).toBe(401);
    expect(res.body.details.code).toBe("AI_AUTH_FAILED");
  });

  it("catches and returns 403 for forbidden errors", async () => {
    const handler = vi
      .fn()
      .mockRejectedValue(new Error("403 Forbidden"));
    const wrapped = withApiErrorHandler(handler);
    const req = new Request("http://localhost/api/test");

    const res = (await wrapped(req)) as unknown as MockResponse;
    expect(res.status).toBe(403);
    expect(res.body.details.code).toBe("AI_FORBIDDEN");
  });

  it("catches and returns 429 for rate limit errors", async () => {
    const handler = vi
      .fn()
      .mockRejectedValue(new Error("429 rate limit exceeded"));
    const wrapped = withApiErrorHandler(handler);
    const req = new Request("http://localhost/api/test");

    const res = (await wrapped(req)) as unknown as MockResponse;
    expect(res.status).toBe(429);
    expect(res.body.details.code).toBe("AI_RATE_LIMITED");
  });

  it("returns 500 with sanitized message for generic errors", async () => {
    const handler = vi
      .fn()
      .mockRejectedValue(new Error("Database connection failed"));
    const wrapped = withApiErrorHandler(handler);
    const req = new Request("http://localhost/api/test");

    const res = (await wrapped(req)) as unknown as MockResponse;
    expect(res.status).toBe(500);
    // P1-3: 500 errors return sanitized message, not raw error details
    expect(res.body.error).toBe("Internal server error");
  });

  it("handles non-Error thrown values", async () => {
    const handler = vi.fn().mockRejectedValue("string error");
    const wrapped = withApiErrorHandler(handler);
    const req = new Request("http://localhost/api/test");

    const res = (await wrapped(req)) as unknown as MockResponse;
    expect(res.status).toBe(500);
    expect(res.body.error).toBe("Internal server error");
  });
});
