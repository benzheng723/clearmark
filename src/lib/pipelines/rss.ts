import { validateExternalUrl } from "./url-validator";

export interface RSSItem {
  title: string;
  summary: string;
  sourceUrl: string;
  publishedAt: string;
  tags: string;
}

/**
 * Fetch and parse an RSS/Atom feed.
 */
export async function fetchRSSFeed(feedUrl: string): Promise<RSSItem[]> {
  validateExternalUrl(feedUrl);

  const response = await fetch(feedUrl);
  if (!response.ok) {
    throw new Error(`RSS feed returned ${response.status}: ${feedUrl}`);
  }

  const xml = await response.text();

  // Detect feed type and parse accordingly
  if (xml.includes("<feed") && xml.includes("xmlns=\"http://www.w3.org/2005/Atom\"")) {
    return parseAtomFeed(xml);
  }
  return parseRSSFeed(xml);
}

function parseRSSFeed(xml: string): RSSItem[] {
  const items: RSSItem[] = [];
  const itemRegex = /<item>([\s\S]*?)<\/item>/g;
  let match;

  while ((match = itemRegex.exec(xml)) !== null) {
    const item = match[1];
    const title = extractCData(item, "title") || "";
    const description = extractCData(item, "description") || "";
    const link = extractTag(item, "link") || "";
    const pubDate = extractTag(item, "pubDate") || "";

    const catRegex = /<category[^>]*>(.*?)<\/category>/g;
    const cats: string[] = [];
    let catMatch;
    while ((catMatch = catRegex.exec(item)) !== null) {
      cats.push(stripCData(catMatch[1]).trim());
    }

    if (title && link) {
      items.push({
        title: title.trim(),
        summary: stripHtml(description).slice(0, 1000).trim(),
        sourceUrl: link.trim(),
        publishedAt: pubDate ? new Date(pubDate).toISOString() : "",
        tags: cats.slice(0, 5).join(","),
      });
    }
  }

  return items;
}

function parseAtomFeed(xml: string): RSSItem[] {
  const items: RSSItem[] = [];
  const entryRegex = /<entry>([\s\S]*?)<\/entry>/g;
  let match;

  while ((match = entryRegex.exec(xml)) !== null) {
    const entry = match[1];
    const title = extractTag(entry, "title") || "";
    const summary = extractTag(entry, "summary") || extractTag(entry, "content") || "";
    const published = extractTag(entry, "published") || extractTag(entry, "updated") || "";

    const linkMatch = entry.match(/<link[^>]*href="([^"]*)"[^>]*/);
    const link = linkMatch?.[1] || "";

    const catRegex = /<category[^>]*term="([^"]*)"[^>]*\/?>/g;
    const cats: string[] = [];
    let catMatch;
    while ((catMatch = catRegex.exec(entry)) !== null) {
      cats.push(catMatch[1]);
    }

    if (title && link) {
      items.push({
        title: title.trim(),
        summary: stripHtml(summary).slice(0, 1000).trim(),
        sourceUrl: link.trim(),
        publishedAt: published,
        tags: cats.slice(0, 5).join(","),
      });
    }
  }

  return items;
}

function extractTag(xml: string, tag: string): string | null {
  const match = xml.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`));
  return match ? stripCData(match[1]) : null;
}

function extractCData(xml: string, tag: string): string | null {
  const raw = extractTag(xml, tag);
  return raw ? stripCData(raw) : null;
}

function stripCData(text: string): string {
  return text.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1");
}

function stripHtml(html: string): string {
  return html.replace(/<[^>]*>/g, "").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"');
}
