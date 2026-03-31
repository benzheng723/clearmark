import { describe, it, expect } from "vitest";
import { createRateLimiter } from "./rate-limiter";

describe("createRateLimiter", () => {
  it("allows requests within limit", () => {
    const limiter = createRateLimiter(3, 60_000);
    expect(limiter.checkLimit().allowed).toBe(true);
    expect(limiter.checkLimit().allowed).toBe(true);
    expect(limiter.checkLimit().allowed).toBe(true);
  });

  it("blocks requests exceeding limit", () => {
    const limiter = createRateLimiter(2, 60_000);
    expect(limiter.checkLimit().allowed).toBe(true);
    expect(limiter.checkLimit().allowed).toBe(true);

    const result = limiter.checkLimit();
    expect(result.allowed).toBe(false);
    expect(result.retryAfterMs).toBeGreaterThanOrEqual(0);
  });

  it("tracks limits per key independently", () => {
    const limiter = createRateLimiter(1, 60_000);
    expect(limiter.checkLimit("user-a").allowed).toBe(true);
    expect(limiter.checkLimit("user-b").allowed).toBe(true);

    // user-a is now blocked, user-b still allowed for new key
    expect(limiter.checkLimit("user-a").allowed).toBe(false);
    expect(limiter.checkLimit("user-c").allowed).toBe(true);
  });

  it("uses 'global' as default key", () => {
    const limiter = createRateLimiter(1, 60_000);
    expect(limiter.checkLimit().allowed).toBe(true);
    expect(limiter.checkLimit().allowed).toBe(false);
    // same as explicit "global"
    expect(limiter.checkLimit("global").allowed).toBe(false);
  });

  it("returns retryAfterMs when blocked", () => {
    const limiter = createRateLimiter(1, 10_000);
    limiter.checkLimit();
    const result = limiter.checkLimit();
    expect(result.allowed).toBe(false);
    expect(typeof result.retryAfterMs).toBe("number");
    expect(result.retryAfterMs!).toBeLessThanOrEqual(10_000);
    expect(result.retryAfterMs!).toBeGreaterThan(0);
  });
});
