/**
 * SSRF protection: validates that a URL does not point to internal/private network addresses.
 */

const PRIVATE_HOSTNAMES = new Set(["localhost"]);
const ALLOWED_PROTOCOLS = new Set(["http:", "https:"]);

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

  // :: (all-zeros, unspecified address)
  if (normalized === "::" || normalized === "0000:0000:0000:0000:0000:0000:0000:0000") {
    return true;
  }

  // ::ffff:x.x.x.x (IPv4-mapped IPv6, dotted-decimal form)
  const v4MappedMatch = normalized.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
  if (v4MappedMatch) {
    return isPrivateIPv4(v4MappedMatch[1]);
  }

  // ::ffff:HHHH:HHHH (IPv4-mapped IPv6, hex form — Node.js URL parser output)
  const v4MappedHexMatch = normalized.match(/^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/);
  if (v4MappedHexMatch) {
    const hi = parseInt(v4MappedHexMatch[1], 16);
    const lo = parseInt(v4MappedHexMatch[2], 16);
    const ip = `${(hi >> 8) & 0xff}.${hi & 0xff}.${(lo >> 8) & 0xff}.${lo & 0xff}`;
    return isPrivateIPv4(ip);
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
 * Convert a decimal IP (e.g. "2130706433") to dotted-decimal (e.g. "127.0.0.1").
 * Returns null if not a valid decimal IP.
 */
function decimalToIPv4(host: string): string | null {
  if (!/^\d+$/.test(host)) return null;
  const num = Number(host);
  if (!Number.isFinite(num) || num < 0 || num > 0xffffffff) return null;
  return [
    (num >>> 24) & 0xff,
    (num >>> 16) & 0xff,
    (num >>> 8) & 0xff,
    num & 0xff,
  ].join(".");
}

/**
 * Convert a hexadecimal IP (e.g. "0x7f000001") to dotted-decimal (e.g. "127.0.0.1").
 * Returns null if not a valid hex IP.
 */
function hexToIPv4(host: string): string | null {
  if (!/^0x[0-9a-f]+$/i.test(host)) return null;
  const num = parseInt(host, 16);
  if (!Number.isFinite(num) || num < 0 || num > 0xffffffff) return null;
  return [
    (num >>> 24) & 0xff,
    (num >>> 16) & 0xff,
    (num >>> 8) & 0xff,
    num & 0xff,
  ].join(".");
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

  // Only allow http: and https: protocols
  if (!ALLOWED_PROTOCOLS.has(parsed.protocol)) {
    throw new Error("Only http and https protocols are allowed");
  }

  // Check known private hostnames
  if (PRIVATE_HOSTNAMES.has(hostname)) {
    throw new Error("Requests to internal addresses are not allowed");
  }

  // Strip IPv6 brackets if present (URL parser already does this, but be safe)
  const cleanHost = hostname.replace(/^\[|\]$/g, "");

  // Check decimal IP notation (e.g. 2130706433 = 127.0.0.1)
  const decimalIP = decimalToIPv4(cleanHost);
  if (decimalIP && isPrivateIPv4(decimalIP)) {
    throw new Error("Requests to internal addresses are not allowed");
  }

  // Check hexadecimal IP notation (e.g. 0x7f000001 = 127.0.0.1)
  const hexIP = hexToIPv4(cleanHost);
  if (hexIP && isPrivateIPv4(hexIP)) {
    throw new Error("Requests to internal addresses are not allowed");
  }

  // Check IPv4 private ranges
  if (isPrivateIPv4(cleanHost)) {
    throw new Error("Requests to internal addresses are not allowed");
  }

  // Check IPv6 private ranges
  if (isPrivateIPv6(cleanHost)) {
    throw new Error("Requests to internal addresses are not allowed");
  }
}
