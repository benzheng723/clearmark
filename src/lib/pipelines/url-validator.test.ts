import { describe, it, expect } from "vitest";
import { validateExternalUrl } from "./url-validator";

describe("validateExternalUrl", () => {
  it("allows valid external URLs", () => {
    expect(() => validateExternalUrl("https://example.com/feed.xml")).not.toThrow();
    expect(() => validateExternalUrl("https://rss.nytimes.com/services/xml/rss/nyt/HomePage.xml")).not.toThrow();
    expect(() => validateExternalUrl("http://feeds.bbci.co.uk/news/rss.xml")).not.toThrow();
  });

  it("blocks localhost", () => {
    expect(() => validateExternalUrl("http://localhost/admin")).toThrow("internal addresses");
    expect(() => validateExternalUrl("http://localhost:3000/api")).toThrow("internal addresses");
  });

  it("blocks 127.x.x.x loopback range", () => {
    expect(() => validateExternalUrl("http://127.0.0.1/")).toThrow("internal addresses");
    expect(() => validateExternalUrl("http://127.0.0.2:8080/path")).toThrow("internal addresses");
    expect(() => validateExternalUrl("http://127.255.255.255/")).toThrow("internal addresses");
  });

  it("blocks 10.x.x.x private range", () => {
    expect(() => validateExternalUrl("http://10.0.0.1/")).toThrow("internal addresses");
    expect(() => validateExternalUrl("http://10.255.255.255/")).toThrow("internal addresses");
  });

  it("blocks 172.16-31.x.x private range", () => {
    expect(() => validateExternalUrl("http://172.16.0.1/")).toThrow("internal addresses");
    expect(() => validateExternalUrl("http://172.31.255.255/")).toThrow("internal addresses");
    // 172.15.x.x and 172.32.x.x should be allowed
    expect(() => validateExternalUrl("http://172.15.0.1/")).not.toThrow();
    expect(() => validateExternalUrl("http://172.32.0.1/")).not.toThrow();
  });

  it("blocks 192.168.x.x private range", () => {
    expect(() => validateExternalUrl("http://192.168.0.1/")).toThrow("internal addresses");
    expect(() => validateExternalUrl("http://192.168.1.100/")).toThrow("internal addresses");
  });

  it("blocks 169.254.x.x link-local range", () => {
    expect(() => validateExternalUrl("http://169.254.0.1/")).toThrow("internal addresses");
    expect(() => validateExternalUrl("http://169.254.169.254/latest/meta-data/")).toThrow("internal addresses");
  });

  it("blocks 0.0.0.0", () => {
    expect(() => validateExternalUrl("http://0.0.0.0/")).toThrow("internal addresses");
  });

  it("blocks IPv6 loopback ::1", () => {
    expect(() => validateExternalUrl("http://[::1]/")).toThrow("internal addresses");
  });

  it("blocks IPv6 unique local (fc00::/7)", () => {
    expect(() => validateExternalUrl("http://[fc00::1]/")).toThrow("internal addresses");
    expect(() => validateExternalUrl("http://[fd12:3456::1]/")).toThrow("internal addresses");
  });

  it("blocks IPv6 link-local (fe80::/10)", () => {
    expect(() => validateExternalUrl("http://[fe80::1]/")).toThrow("internal addresses");
  });

  it("throws on invalid URL format", () => {
    expect(() => validateExternalUrl("not-a-url")).toThrow("Invalid URL");
    expect(() => validateExternalUrl("")).toThrow("Invalid URL");
  });

  it("blocks non-http/https protocols", () => {
    expect(() => validateExternalUrl("file:///etc/passwd")).toThrow("Only http and https");
    expect(() => validateExternalUrl("gopher://evil.com/")).toThrow("Only http and https");
    expect(() => validateExternalUrl("ftp://files.example.com/")).toThrow("Only http and https");
    expect(() => validateExternalUrl("data:text/html,<h1>hi</h1>")).toThrow("Only http and https");
  });

  it("blocks IPv4-mapped IPv6 addresses", () => {
    expect(() => validateExternalUrl("http://[::ffff:127.0.0.1]/")).toThrow("internal addresses");
    expect(() => validateExternalUrl("http://[::ffff:10.0.0.1]/")).toThrow("internal addresses");
    expect(() => validateExternalUrl("http://[::ffff:192.168.1.1]/")).toThrow("internal addresses");
  });

  it("blocks IPv6 all-zeros (::)", () => {
    expect(() => validateExternalUrl("http://[::]/")).toThrow("internal addresses");
  });

  it("blocks decimal IP notation (e.g. 2130706433 = 127.0.0.1)", () => {
    // 127.0.0.1 = 2130706433
    expect(() => validateExternalUrl("http://2130706433/")).toThrow("internal addresses");
    // 10.0.0.1 = 167772161
    expect(() => validateExternalUrl("http://167772161/")).toThrow("internal addresses");
    // 192.168.1.1 = 3232235777
    expect(() => validateExternalUrl("http://3232235777/")).toThrow("internal addresses");
  });

  it("blocks hexadecimal IP notation (e.g. 0x7f000001 = 127.0.0.1)", () => {
    expect(() => validateExternalUrl("http://0x7f000001/")).toThrow("internal addresses");
    // 10.0.0.1 = 0x0a000001
    expect(() => validateExternalUrl("http://0x0a000001/")).toThrow("internal addresses");
  });

  it("allows valid decimal/hex that resolve to public IPs", () => {
    // 8.8.8.8 = 134744072
    expect(() => validateExternalUrl("http://134744072/")).not.toThrow();
  });
});
