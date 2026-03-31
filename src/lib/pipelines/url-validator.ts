/**
 * SSRF protection: validates that a URL does not point to internal/private network addresses.
 */

const PRIVATE_HOSTNAMES = new Set(["localhost"]);

/**
 * Check whether an IPv4 address belongs to a private/reserved range.
 */
function isPrivateIPv4(ip: string): boolean {
  const parts = ip.split(".").map(Number);
  if (parts.length !== 4 || parts.some((p) => isNaN(p) || p < 0 || p > 255)) {
    return false;
  }

  const [a, b] = parts;

  // 0.0.0.0
  if (ip === "0.0.0.0") return true;
  // 127.0.0.0/8 (loopback)
  if (a === 127) return true;
  // 10.0.0.0/8
  if (a === 10) return true;
  // 172.16.0.0/12
  if (a === 172 && b >= 16 && b <= 31) return true;
  // 192.168.0.0/16
  if (a === 192 && b === 168) return true;
  // 169.254.0.0/16 (link-local)
  if (a === 169 && b === 254) return true;

  return false;
}

/**
 * Check whether an IPv6 address belongs to a private/reserved range.
 */
function isPrivateIPv6(ip: string): boolean {
  const normalized = ip.toLowerCase();

  // ::1 (loopback)
  if (normalized === "::1" || normalized === "0000:0000:0000:0000:0000:0000:0000:0001") {
    return true;
  }

  // fc00::/7 (unique local addresses: fc00:: - fdff::)
  if (normalized.startsWith("fc") || normalized.startsWith("fd")) {
    return true;
  }

  // fe80::/10 (link-local)
  if (normalized.startsWith("fe8") || normalized.startsWith("fe9") ||
      normalized.startsWith("fea") || normalized.startsWith("feb")) {
    return true;
  }

  return false;
}

/**
 * Validates that the given URL does not target internal/private network addresses.
 * Throws an error if the URL is considered unsafe (SSRF risk).
 *
 * @param url - The URL string to validate
 * @throws Error if the URL targets a private/internal address
 */
export function validateExternalUrl(url: string): void {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error("Invalid URL format");
  }

  const hostname = parsed.hostname.toLowerCase();

  // Check known private hostnames
  if (PRIVATE_HOSTNAMES.has(hostname)) {
    throw new Error("Requests to internal addresses are not allowed");
  }

  // Strip IPv6 brackets if present (URL parser already does this, but be safe)
  const cleanHost = hostname.replace(/^\[|\]$/g, "");

  // Check IPv4 private ranges
  if (isPrivateIPv4(cleanHost)) {
    throw new Error("Requests to internal addresses are not allowed");
  }

  // Check IPv6 private ranges
  if (isPrivateIPv6(cleanHost)) {
    throw new Error("Requests to internal addresses are not allowed");
  }
}
