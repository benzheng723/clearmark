/**
 * Lightweight HTML-to-Markdown converter for Tiptap's HTML output subset.
 */
export function htmlToMarkdown(html: string): string {
  let md = html;

  // Remove wrapper divs
  md = md.replace(/<\/?div[^>]*>/g, "");

  // Headings
  md = md.replace(/<h1[^>]*>(.*?)<\/h1>/gi, (_, c) => `# ${stripTags(c)}\n\n`);
  md = md.replace(/<h2[^>]*>(.*?)<\/h2>/gi, (_, c) => `## ${stripTags(c)}\n\n`);
  md = md.replace(/<h3[^>]*>(.*?)<\/h3>/gi, (_, c) => `### ${stripTags(c)}\n\n`);
  md = md.replace(/<h4[^>]*>(.*?)<\/h4>/gi, (_, c) => `#### ${stripTags(c)}\n\n`);

  // Code blocks (before inline code)
  // Decode entities but do NOT pass through stripTags — use placeholder protection
  const codeSlots: string[] = [];
  md = md.replace(/<pre[^>]*><code[^>]*>([\s\S]*?)<\/code><\/pre>/gi, (_, c) => {
    const decoded = decodeEntities(c.trim());
    const index = codeSlots.length;
    codeSlots.push(`\`\`\`\n${decoded}\n\`\`\``);
    return `\x00CODEBLOCK_${index}\x00\n\n`;
  });

  // Blockquotes
  md = md.replace(/<blockquote[^>]*>([\s\S]*?)<\/blockquote>/gi, (_, c) => {
    const inner = stripTags(c).trim();
    return inner
      .split("\n")
      .map((line: string) => `> ${line}`)
      .join("\n") + "\n\n";
  });

  // Horizontal rules
  md = md.replace(/<hr\s*\/?>/gi, "---\n\n");

  // Unordered lists
  md = md.replace(/<ul[^>]*>([\s\S]*?)<\/ul>/gi, (_, c) => {
    return convertListItems(c, "-") + "\n";
  });

  // Ordered lists
  md = md.replace(/<ol[^>]*>([\s\S]*?)<\/ol>/gi, (_, c) => {
    return convertListItems(c, "1.") + "\n";
  });

  // Links
  md = md.replace(/<a[^>]*href="([^"]*)"[^>]*>(.*?)<\/a>/gi, (_, href, text) => {
    return `[${stripTags(text)}](${href})`;
  });

  // Bold
  md = md.replace(/<(strong|b)>(.*?)<\/\1>/gi, (_, __, c) => `**${c}**`);

  // Italic
  md = md.replace(/<(em|i)>(.*?)<\/\1>/gi, (_, __, c) => `*${c}*`);

  // Strikethrough
  md = md.replace(/<(del|s|strike)>(.*?)<\/\1>/gi, (_, __, c) => `~~${c}~~`);

  // Inline code — also protect with placeholders
  md = md.replace(/<code>(.*?)<\/code>/gi, (_, c) => {
    const decoded = decodeEntities(c);
    const index = codeSlots.length;
    codeSlots.push(`\`${decoded}\``);
    return `\x00CODEBLOCK_${index}\x00`;
  });

  // Paragraphs
  md = md.replace(/<p[^>]*>(.*?)<\/p>/gi, (_, c) => `${c.trim()}\n\n`);

  // Line breaks
  md = md.replace(/<br\s*\/?>/gi, "\n");

  // Strip remaining tags (placeholders are safe — they contain no < >)
  md = stripTags(md);

  // Decode HTML entities
  md = decodeEntities(md);

  // Restore protected code blocks and inline code
  md = md.replace(/\x00CODEBLOCK_(\d+)\x00/g, (_, i) => codeSlots[Number(i)]);

  // Clean up excessive newlines
  md = md.replace(/\n{3,}/g, "\n\n").trim();

  return md + "\n";
}

function stripTags(html: string): string {
  return html.replace(/<[^>]*>/g, "");
}

function decodeEntities(text: string): string {
  return text
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, " ");
}

function convertListItems(html: string, marker: string): string {
  const items: string[] = [];
  const regex = /<li[^>]*>([\s\S]*?)<\/li>/gi;
  let match;
  let index = 0;

  while ((match = regex.exec(html)) !== null) {
    index++;
    const prefix = marker === "1." ? `${index}.` : marker;
    items.push(`${prefix} ${stripTags(match[1]).trim()}`);
  }

  return items.join("\n");
}
