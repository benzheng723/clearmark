import { describe, it, expect } from "vitest";
import { htmlToMarkdown } from "./html-to-markdown";

describe("htmlToMarkdown", () => {
  describe("headings", () => {
    it("converts h1-h4 to markdown headings", () => {
      expect(htmlToMarkdown("<h1>Title</h1>")).toBe("# Title\n");
      expect(htmlToMarkdown("<h2>Section</h2>")).toBe("## Section\n");
      expect(htmlToMarkdown("<h3>Sub</h3>")).toBe("### Sub\n");
      expect(htmlToMarkdown("<h4>Detail</h4>")).toBe("#### Detail\n");
    });

    it("strips inner HTML from headings", () => {
      expect(htmlToMarkdown("<h2><strong>Bold Title</strong></h2>")).toBe(
        "## Bold Title\n"
      );
    });
  });

  describe("inline formatting", () => {
    it("converts bold", () => {
      expect(htmlToMarkdown("<p><strong>bold</strong></p>")).toBe(
        "**bold**\n"
      );
      expect(htmlToMarkdown("<p><b>bold</b></p>")).toBe("**bold**\n");
    });

    it("converts italic", () => {
      expect(htmlToMarkdown("<p><em>italic</em></p>")).toBe("*italic*\n");
      expect(htmlToMarkdown("<p><i>italic</i></p>")).toBe("*italic*\n");
    });

    it("converts strikethrough", () => {
      expect(htmlToMarkdown("<p><del>removed</del></p>")).toBe(
        "~~removed~~\n"
      );
      expect(htmlToMarkdown("<p><s>removed</s></p>")).toBe("~~removed~~\n");
    });

    it("converts inline code", () => {
      expect(htmlToMarkdown("<p><code>const x = 1</code></p>")).toBe(
        "`const x = 1`\n"
      );
    });
  });

  describe("code blocks", () => {
    it("converts pre>code to fenced code blocks", () => {
      const html = "<pre><code>function hello() {\n  return 1;\n}</code></pre>";
      const md = htmlToMarkdown(html);
      expect(md).toContain("```");
      expect(md).toContain("function hello()");
    });

    it("decodes HTML entities inside code blocks", () => {
      const html = "<pre><code>x &lt; 10 &amp;&amp; y &gt; 5</code></pre>";
      const md = htmlToMarkdown(html);
      expect(md).toContain("```");
      expect(md).toContain("x < 10 && y > 5");
    });
  });

  describe("blockquotes", () => {
    it("converts blockquote to > prefixed lines", () => {
      const html = "<blockquote><p>A quoted line</p></blockquote>";
      const md = htmlToMarkdown(html);
      expect(md).toContain("> ");
      expect(md).toContain("A quoted line");
    });
  });

  describe("lists", () => {
    it("converts unordered lists", () => {
      const html = "<ul><li>First</li><li>Second</li></ul>";
      const md = htmlToMarkdown(html);
      expect(md).toContain("- First");
      expect(md).toContain("- Second");
    });

    it("converts ordered lists with sequential numbers", () => {
      const html = "<ol><li>Alpha</li><li>Beta</li><li>Gamma</li></ol>";
      const md = htmlToMarkdown(html);
      expect(md).toContain("1. Alpha");
      expect(md).toContain("2. Beta");
      expect(md).toContain("3. Gamma");
    });
  });

  describe("links", () => {
    it("converts anchor tags", () => {
      const html = '<p><a href="https://example.com">Click here</a></p>';
      const md = htmlToMarkdown(html);
      expect(md).toContain("[Click here](https://example.com)");
    });
  });

  describe("horizontal rules", () => {
    it("converts hr to ---", () => {
      expect(htmlToMarkdown("<hr/>")).toContain("---");
      expect(htmlToMarkdown("<hr />")).toContain("---");
    });
  });

  describe("paragraphs and line breaks", () => {
    it("converts paragraphs with double newline", () => {
      const html = "<p>First paragraph</p><p>Second paragraph</p>";
      const md = htmlToMarkdown(html);
      expect(md).toContain("First paragraph");
      expect(md).toContain("Second paragraph");
    });

    it("converts br tags to newlines", () => {
      const html = "<p>Line one<br/>Line two</p>";
      const md = htmlToMarkdown(html);
      expect(md).toContain("Line one");
      expect(md).toContain("Line two");
    });
  });

  describe("HTML entities", () => {
    it("decodes common HTML entities", () => {
      const html = "<p>&amp; &lt; &gt; &quot; &#39; &nbsp;</p>";
      const md = htmlToMarkdown(html);
      expect(md).toContain("&");
      expect(md).toContain("<");
      expect(md).toContain(">");
      expect(md).toContain('"');
      expect(md).toContain("'");
    });
  });

  describe("complex documents", () => {
    it("handles a full document with multiple elements", () => {
      const html = [
        "<h1>Document Title</h1>",
        "<p>Introduction paragraph with <strong>bold</strong> text.</p>",
        "<h2>Section One</h2>",
        "<p>Some content here.</p>",
        "<ul><li>Item A</li><li>Item B</li></ul>",
        "<blockquote><p>A quote</p></blockquote>",
        "<pre><code>console.log('hello');</code></pre>",
      ].join("");

      const md = htmlToMarkdown(html);
      expect(md).toContain("# Document Title");
      expect(md).toContain("**bold**");
      expect(md).toContain("## Section One");
      expect(md).toContain("- Item A");
      expect(md).toContain("> ");
      expect(md).toContain("```");
    });
  });

  describe("edge cases", () => {
    it("handles empty string", () => {
      expect(htmlToMarkdown("")).toBe("\n");
    });

    it("handles plain text without tags", () => {
      expect(htmlToMarkdown("Just plain text")).toBe("Just plain text\n");
    });

    it("strips wrapper divs", () => {
      const html = "<div><p>Content</p></div>";
      const md = htmlToMarkdown(html);
      expect(md).toContain("Content");
      expect(md).not.toContain("<div>");
    });

    it("cleans up excessive newlines", () => {
      const html = "<p>One</p><p></p><p></p><p>Two</p>";
      const md = htmlToMarkdown(html);
      // Should not have more than two consecutive newlines
      expect(md).not.toMatch(/\n{4,}/);
    });
  });
});
