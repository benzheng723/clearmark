import { describe, it, expect } from "vitest";

// We test the XML parsing logic by importing and calling the module
// Since parseRSSFeed / parseAtomFeed are private, we test via fetchRSSFeed
// by mocking the fetch function. Alternatively we test the exported types
// and verify the parsing behavior through the public interface.

// For now, we'll test the internal parsing by extracting testable patterns.
// Since the parsing functions are not exported, we test via integration approach.

import { fetchRSSFeed } from "./rss";
import { vi } from "vitest";

function mockFetch(body: string, ok = true, status = 200) {
  global.fetch = vi.fn().mockResolvedValue({
    ok,
    status,
    text: () => Promise.resolve(body),
  });
}

describe("fetchRSSFeed", () => {
  describe("RSS 2.0 parsing", () => {
    it("parses standard RSS items", async () => {
      const xml = `<?xml version="1.0"?>
<rss version="2.0">
  <channel>
    <title>Test Feed</title>
    <item>
      <title>Article One</title>
      <link>https://example.com/1</link>
      <description>First article summary</description>
      <pubDate>Mon, 01 Jan 2026 00:00:00 GMT</pubDate>
      <category>Tech</category>
      <category>AI</category>
    </item>
    <item>
      <title>Article Two</title>
      <link>https://example.com/2</link>
      <description>Second article</description>
    </item>
  </channel>
</rss>`;

      mockFetch(xml);
      const items = await fetchRSSFeed("https://example.com/rss");

      expect(items).toHaveLength(2);
      expect(items[0].title).toBe("Article One");
      expect(items[0].sourceUrl).toBe("https://example.com/1");
      expect(items[0].summary).toBe("First article summary");
      expect(items[0].tags).toContain("Tech");
      expect(items[0].tags).toContain("AI");
      expect(items[1].title).toBe("Article Two");
    });

    it("handles CDATA in title and description", async () => {
      const xml = `<?xml version="1.0"?>
<rss version="2.0">
  <channel>
    <item>
      <title><![CDATA[Title with <special> chars]]></title>
      <link>https://example.com/cdata</link>
      <description><![CDATA[<p>HTML in description</p>]]></description>
    </item>
  </channel>
</rss>`;

      mockFetch(xml);
      const items = await fetchRSSFeed("https://example.com/rss");

      expect(items).toHaveLength(1);
      expect(items[0].title).toBe("Title with <special> chars");
      // HTML should be stripped from summary
      expect(items[0].summary).not.toContain("<p>");
    });

    it("skips items without title or link", async () => {
      const xml = `<?xml version="1.0"?>
<rss version="2.0">
  <channel>
    <item>
      <description>No title or link</description>
    </item>
    <item>
      <title>Has Title</title>
      <link>https://example.com/valid</link>
    </item>
  </channel>
</rss>`;

      mockFetch(xml);
      const items = await fetchRSSFeed("https://example.com/rss");
      expect(items).toHaveLength(1);
      expect(items[0].title).toBe("Has Title");
    });

    it("limits tags to 5", async () => {
      const categories = Array.from(
        { length: 8 },
        (_, i) => `<category>Cat${i}</category>`
      ).join("");
      const xml = `<?xml version="1.0"?>
<rss version="2.0">
  <channel>
    <item>
      <title>Many Tags</title>
      <link>https://example.com/tags</link>
      ${categories}
    </item>
  </channel>
</rss>`;

      mockFetch(xml);
      const items = await fetchRSSFeed("https://example.com/rss");
      const tagCount = items[0].tags.split(",").length;
      expect(tagCount).toBeLessThanOrEqual(5);
    });

    it("truncates summary to 1000 characters", async () => {
      const longDesc = "a".repeat(2000);
      const xml = `<?xml version="1.0"?>
<rss version="2.0">
  <channel>
    <item>
      <title>Long</title>
      <link>https://example.com/long</link>
      <description>${longDesc}</description>
    </item>
  </channel>
</rss>`;

      mockFetch(xml);
      const items = await fetchRSSFeed("https://example.com/rss");
      expect(items[0].summary.length).toBeLessThanOrEqual(1000);
    });
  });

  describe("Atom feed parsing", () => {
    it("parses Atom entries", async () => {
      const xml = `<?xml version="1.0"?>
<feed xmlns="http://www.w3.org/2005/Atom">
  <title>Atom Feed</title>
  <entry>
    <title>Atom Article</title>
    <link href="https://example.com/atom/1" rel="alternate"/>
    <summary>Atom summary here</summary>
    <published>2026-01-15T10:00:00Z</published>
    <category term="Science"/>
  </entry>
</feed>`;

      mockFetch(xml);
      const items = await fetchRSSFeed("https://example.com/atom");

      expect(items).toHaveLength(1);
      expect(items[0].title).toBe("Atom Article");
      expect(items[0].sourceUrl).toBe("https://example.com/atom/1");
      expect(items[0].summary).toBe("Atom summary here");
      expect(items[0].tags).toBe("Science");
    });

    it("falls back to content if summary is missing", async () => {
      const xml = `<?xml version="1.0"?>
<feed xmlns="http://www.w3.org/2005/Atom">
  <entry>
    <title>No Summary</title>
    <link href="https://example.com/nosummary" rel="alternate"/>
    <content>Content as fallback</content>
  </entry>
</feed>`;

      mockFetch(xml);
      const items = await fetchRSSFeed("https://example.com/atom");
      expect(items[0].summary).toBe("Content as fallback");
    });
  });

  describe("error handling", () => {
    it("throws on non-OK response", async () => {
      mockFetch("", false, 404);
      await expect(fetchRSSFeed("https://example.com/bad")).rejects.toThrow(
        "RSS feed returned 404"
      );
    });

    it("returns empty array for feed with no items", async () => {
      const xml = `<?xml version="1.0"?>
<rss version="2.0">
  <channel>
    <title>Empty Feed</title>
  </channel>
</rss>`;

      mockFetch(xml);
      const items = await fetchRSSFeed("https://example.com/empty");
      expect(items).toHaveLength(0);
    });
  });
});
