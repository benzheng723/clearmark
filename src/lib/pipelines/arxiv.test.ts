import { describe, it, expect, vi } from "vitest";
import { fetchArxivPapers } from "./arxiv";

function mockFetch(body: string, ok = true, status = 200) {
  global.fetch = vi.fn().mockResolvedValue({
    ok,
    status,
    text: () => Promise.resolve(body),
  });
}

describe("fetchArxivPapers", () => {
  it("parses arXiv API response entries", async () => {
    const xml = `<?xml version="1.0"?>
<feed xmlns="http://www.w3.org/2005/Atom">
  <entry>
    <title>Attention Is All You Need</title>
    <summary>We propose a new architecture called the Transformer.</summary>
    <published>2026-01-01T00:00:00Z</published>
    <link href="https://arxiv.org/abs/1706.03762" rel="alternate"/>
    <author><name>Ashish Vaswani</name></author>
    <author><name>Noam Shazeer</name></author>
    <category term="cs.CL" scheme="http://arxiv.org/schemas/atom"/>
    <category term="cs.AI" scheme="http://arxiv.org/schemas/atom"/>
  </entry>
</feed>`;

    mockFetch(xml);
    const papers = await fetchArxivPapers(["transformer"]);

    expect(papers).toHaveLength(1);
    expect(papers[0].title).toBe("Attention Is All You Need");
    expect(papers[0].summary).toContain("Transformer");
    expect(papers[0].sourceUrl).toBe("https://arxiv.org/abs/1706.03762");
    expect(papers[0].authors).toContain("Ashish Vaswani");
    expect(papers[0].authors).toContain("Noam Shazeer");
    expect(papers[0].tags).toContain("cs.CL");
    expect(papers[0].tags).toContain("cs.AI");
    expect(papers[0].publishedAt).toBe("2026-01-01T00:00:00Z");
  });

  it("handles multiple entries", async () => {
    const xml = `<?xml version="1.0"?>
<feed xmlns="http://www.w3.org/2005/Atom">
  <entry>
    <title>Paper One</title>
    <summary>Summary one</summary>
    <link href="https://arxiv.org/abs/001" rel="alternate"/>
    <author><name>Author A</name></author>
  </entry>
  <entry>
    <title>Paper Two</title>
    <summary>Summary two</summary>
    <link href="https://arxiv.org/abs/002" rel="alternate"/>
    <author><name>Author B</name></author>
  </entry>
</feed>`;

    mockFetch(xml);
    const papers = await fetchArxivPapers(["deep learning"]);
    expect(papers).toHaveLength(2);
  });

  it("truncates summary to 1000 chars", async () => {
    const longSummary = "x".repeat(2000);
    const xml = `<?xml version="1.0"?>
<feed xmlns="http://www.w3.org/2005/Atom">
  <entry>
    <title>Long Paper</title>
    <summary>${longSummary}</summary>
    <link href="https://arxiv.org/abs/long" rel="alternate"/>
  </entry>
</feed>`;

    mockFetch(xml);
    const papers = await fetchArxivPapers(["test"]);
    expect(papers[0].summary.length).toBeLessThanOrEqual(1000);
  });

  it("limits authors to 5", async () => {
    const authors = Array.from(
      { length: 8 },
      (_, i) => `<author><name>Author ${i}</name></author>`
    ).join("");
    const xml = `<?xml version="1.0"?>
<feed xmlns="http://www.w3.org/2005/Atom">
  <entry>
    <title>Many Authors</title>
    <summary>A paper</summary>
    <link href="https://arxiv.org/abs/many" rel="alternate"/>
    ${authors}
  </entry>
</feed>`;

    mockFetch(xml);
    const papers = await fetchArxivPapers(["test"]);
    const authorCount = papers[0].authors.split(", ").length;
    expect(authorCount).toBeLessThanOrEqual(5);
  });

  it("limits tags to 5", async () => {
    const cats = Array.from(
      { length: 8 },
      (_, i) => `<category term="cs.${i}" scheme="http://arxiv.org/schemas/atom"/>`
    ).join("");
    const xml = `<?xml version="1.0"?>
<feed xmlns="http://www.w3.org/2005/Atom">
  <entry>
    <title>Many Tags</title>
    <summary>A paper</summary>
    <link href="https://arxiv.org/abs/tags" rel="alternate"/>
    ${cats}
  </entry>
</feed>`;

    mockFetch(xml);
    const papers = await fetchArxivPapers(["test"]);
    const tagCount = papers[0].tags.split(",").length;
    expect(tagCount).toBeLessThanOrEqual(5);
  });

  it("throws on non-OK response", async () => {
    mockFetch("", false, 503);
    await expect(fetchArxivPapers(["test"])).rejects.toThrow(
      "arXiv API returned 503"
    );
  });

  it("constructs correct query URL", async () => {
    mockFetch('<feed xmlns="http://www.w3.org/2005/Atom"></feed>');
    await fetchArxivPapers(["machine learning", "NLP"], 5);

    expect(global.fetch).toHaveBeenCalledWith(
      expect.stringContaining("all:machine%20learning+AND+all:NLP")
    );
    expect(global.fetch).toHaveBeenCalledWith(
      expect.stringContaining("max_results=5")
    );
  });

  it("returns empty array when no entries found", async () => {
    const xml = `<?xml version="1.0"?>
<feed xmlns="http://www.w3.org/2005/Atom">
  <title>arXiv Search Results</title>
</feed>`;

    mockFetch(xml);
    const papers = await fetchArxivPapers(["nonexistent_topic_xyz"]);
    expect(papers).toHaveLength(0);
  });
});
