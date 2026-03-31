export interface ArxivPaper {
  title: string;
  summary: string;
  sourceUrl: string;
  publishedAt: string;
  authors: string;
  tags: string;
}

/**
 * Fetch papers from arXiv API by keywords.
 */
export async function fetchArxivPapers(
  keywords: string[],
  maxResults: number = 10
): Promise<ArxivPaper[]> {
  const query = keywords
    .map((k) => `all:${encodeURIComponent(k.trim())}`)
    .join("+AND+");

  const url = `https://export.arxiv.org/api/query?search_query=${query}&start=0&max_results=${maxResults}&sortBy=submittedDate&sortOrder=descending`;

  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`arXiv API returned ${response.status}`);
  }

  const xml = await response.text();
  return parseArxivXml(xml);
}

function parseArxivXml(xml: string): ArxivPaper[] {
  const papers: ArxivPaper[] = [];
  const entryRegex = /<entry>([\s\S]*?)<\/entry>/g;
  let entryMatch;

  while ((entryMatch = entryRegex.exec(xml)) !== null) {
    const entry = entryMatch[1];

    const title = extractTag(entry, "title")?.replace(/\s+/g, " ").trim() || "";
    const summary = extractTag(entry, "summary")?.replace(/\s+/g, " ").trim() || "";
    const published = extractTag(entry, "published") || "";

    // Get the abstract page link (not PDF)
    const linkMatch = entry.match(/<link[^>]*href="([^"]*)"[^>]*rel="alternate"/);
    const sourceUrl = linkMatch?.[1] || "";

    // Authors
    const authorRegex = /<author>\s*<name>(.*?)<\/name>/g;
    const authors: string[] = [];
    let authorMatch;
    while ((authorMatch = authorRegex.exec(entry)) !== null) {
      authors.push(authorMatch[1].trim());
    }

    // Categories as tags
    const catRegex = /<category[^>]*term="([^"]*)"[^>]*\/>/g;
    const cats: string[] = [];
    let catMatch;
    while ((catMatch = catRegex.exec(entry)) !== null) {
      cats.push(catMatch[1]);
    }

    if (title && sourceUrl) {
      papers.push({
        title,
        summary: summary.slice(0, 1000),
        sourceUrl,
        publishedAt: published,
        authors: authors.slice(0, 5).join(", "),
        tags: cats.slice(0, 5).join(","),
      });
    }
  }

  return papers;
}

function extractTag(xml: string, tag: string): string | null {
  const match = xml.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`));
  return match ? match[1] : null;
}
