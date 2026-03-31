import { describe, it, expect } from "vitest";
import { computeDiff, diffStats } from "./diff";
import { htmlToMarkdown } from "./html-to-markdown";

describe("computeDiff", () => {
  it("returns empty for identical texts", () => {
    const diff = computeDiff("hello\nworld", "hello\nworld");
    expect(diff.every((l) => l.type === "unchanged")).toBe(true);
    expect(diff.length).toBe(2);
  });

  it("detects added lines", () => {
    const diff = computeDiff("a\nb", "a\nb\nc");
    const added = diff.filter((l) => l.type === "added");
    expect(added.length).toBe(1);
    expect(added[0].content).toBe("c");
  });

  it("detects removed lines", () => {
    const diff = computeDiff("a\nb\nc", "a\nc");
    const removed = diff.filter((l) => l.type === "removed");
    expect(removed.length).toBe(1);
    expect(removed[0].content).toBe("b");
  });

  it("handles empty old text", () => {
    const diff = computeDiff("", "hello");
    const added = diff.filter((l) => l.type === "added");
    expect(added.length).toBeGreaterThanOrEqual(1);
    expect(added.some((l) => l.content === "hello")).toBe(true);
  });

  it("handles empty new text", () => {
    const diff = computeDiff("hello", "");
    const removed = diff.filter((l) => l.type === "removed");
    expect(removed.length).toBeGreaterThanOrEqual(1);
    expect(removed.some((l) => l.content === "hello")).toBe(true);
  });
});

describe("diffStats", () => {
  it("counts added, removed, unchanged", () => {
    const diff = computeDiff("a\nb\nc", "a\nd\nc");
    const stats = diffStats(diff);
    expect(stats.unchanged).toBe(2);
    expect(stats.added).toBe(1);
    expect(stats.removed).toBe(1);
  });
});

describe("htmlToMarkdown", () => {
  it("converts headings", () => {
    const md = htmlToMarkdown("<h1>Title</h1><h2>Sub</h2>");
    expect(md).toContain("# Title");
    expect(md).toContain("## Sub");
  });

  it("converts paragraphs", () => {
    const md = htmlToMarkdown("<p>Hello world</p>");
    expect(md).toContain("Hello world");
  });

  it("converts bold and italic", () => {
    const md = htmlToMarkdown("<p><strong>bold</strong> and <em>italic</em></p>");
    expect(md).toContain("**bold**");
    expect(md).toContain("*italic*");
  });

  it("converts code blocks", () => {
    const md = htmlToMarkdown("<pre><code>const x = 1;</code></pre>");
    expect(md).toContain("```");
    expect(md).toContain("const x = 1;");
  });

  it("converts inline code", () => {
    const md = htmlToMarkdown("<p>Use <code>npm</code> here</p>");
    expect(md).toContain("`npm`");
  });

  it("converts links", () => {
    const md = htmlToMarkdown('<p><a href="https://example.com">link</a></p>');
    expect(md).toContain("[link](https://example.com)");
  });

  it("converts unordered lists", () => {
    const md = htmlToMarkdown("<ul><li>one</li><li>two</li></ul>");
    expect(md).toContain("- one");
    expect(md).toContain("- two");
  });

  it("converts ordered lists", () => {
    const md = htmlToMarkdown("<ol><li>first</li><li>second</li></ol>");
    expect(md).toContain("1. first");
    expect(md).toContain("2. second");
  });

  it("converts blockquotes", () => {
    const md = htmlToMarkdown("<blockquote><p>quote</p></blockquote>");
    expect(md).toContain("> ");
  });

  it("converts horizontal rules", () => {
    const md = htmlToMarkdown("<hr/>");
    expect(md).toContain("---");
  });

  it("decodes HTML entities", () => {
    const md = htmlToMarkdown("<p>&amp; &lt; &gt; &quot;</p>");
    expect(md).toContain("& < > \"");
  });

  it("converts strikethrough", () => {
    const md = htmlToMarkdown("<p><del>deleted</del></p>");
    expect(md).toContain("~~deleted~~");
  });
});
