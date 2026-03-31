/**
 * In-memory sliding window rate limiter.
 */

interface RateLimitResult {
  allowed: boolean;
  retryAfterMs?: number;
}

/**
 * Creates a sliding window rate limiter.
 *
 * @param maxRequests - Maximum number of requests allowed within the window
 * @param windowMs   - Window duration in milliseconds
 * @returns An object with a `checkLimit` method
 */
export function createRateLimiter(
  maxRequests: number,
  windowMs: number
) {
  // Map of key -> sorted array of request timestamps
  const windows: Map<string, number[]> = new Map();

  return {
    /**
     * Check whether a request identified by `key` is within the rate limit.
     * Each call to checkLimit that returns `allowed: true` is counted as a request.
     *
     * @param key - An identifier for the client (e.g. IP address). Defaults to "global".
     */
    checkLimit(key: string = "global"): RateLimitResult {
      const now = Date.now();
      const windowStart = now - windowMs;

      let timestamps = windows.get(key);
      if (!timestamps) {
        timestamps = [];
        windows.set(key, timestamps);
      }

      // Remove timestamps outside the current window
      while (timestamps.length > 0 && timestamps[0] <= windowStart) {
        timestamps.shift();
      }

      // Clean up stale empty keys to prevent memory leak
      if (timestamps.length === 0 && windows.size > 10) {
        for (const [k, v] of windows) {
          if (v.length === 0) windows.delete(k);
        }
        // Re-create entry for current key
        timestamps = [];
        windows.set(key, timestamps);
      }

      if (timestamps.length >= maxRequests) {
        // Calculate how long until the earliest request in the window expires
        const oldestInWindow = timestamps[0];
        const retryAfterMs = oldestInWindow + windowMs - now;
        return { allowed: false, retryAfterMs: Math.max(retryAfterMs, 0) };
      }

      // Record this request
      timestamps.push(now);
      return { allowed: true };
    },
  };
}
