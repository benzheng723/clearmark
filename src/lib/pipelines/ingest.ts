import { fetchArxivPapers } from "./arxiv";
import { fetchRSSFeed } from "./rss";
import { fetchGitHubTrending } from "./github-trending";
import {
  insertKnowledgeItem,
  getKnowledgeItemByUrl,
} from "@/lib/db/knowledge";

export interface IngestConfig {
  arxiv?: { keywords: string[]; maxResults?: number };
  rss?: { feedUrls: string[] };
  github?: { language?: string; since?: string };
}

export interface IngestResult {
  added: number;
  skipped: number;
  errors: string[];
}

export async function ingestFromPipeline(
  source: "arxiv" | "rss" | "github",
  config: IngestConfig
): Promise<IngestResult> {
  const result: IngestResult = { added: 0, skipped: 0, errors: [] };

  try {
    switch (source) {
      case "arxiv": {
        if (!config.arxiv?.keywords?.length) {
          result.errors.push("No arXiv keywords provided");
          break;
        }
        const papers = await fetchArxivPapers(
          config.arxiv.keywords,
          config.arxiv.maxResults || 10
        );
        for (const paper of papers) {
          await ingestItem(
            {
              source_type: "arxiv",
              source_url: paper.sourceUrl,
              title: paper.title,
              summary: paper.summary,
              tags: paper.tags,
              published_at: paper.publishedAt,
            },
            result
          );
        }
        break;
      }

      case "rss": {
        if (!config.rss?.feedUrls?.length) {
          result.errors.push("No RSS feed URLs provided");
          break;
        }
        for (const feedUrl of config.rss.feedUrls) {
          try {
            const items = await fetchRSSFeed(feedUrl);
            for (const item of items) {
              await ingestItem(
                {
                  source_type: "rss",
                  source_url: item.sourceUrl,
                  title: item.title,
                  summary: item.summary,
                  tags: item.tags,
                  published_at: item.publishedAt,
                },
                result
              );
            }
          } catch (err) {
            result.errors.push(
              `RSS feed error (${feedUrl}): ${err instanceof Error ? err.message : String(err)}`
            );
          }
        }
        break;
      }

      case "github": {
        const repos = await fetchGitHubTrending(
          config.github?.language,
          config.github?.since
        );
        for (const repo of repos) {
          await ingestItem(
            {
              source_type: "github",
              source_url: repo.sourceUrl,
              title: repo.title,
              summary: repo.summary,
              tags: repo.tags,
            },
            result
          );
        }
        break;
      }
    }
  } catch (err) {
    result.errors.push(
      `Pipeline error: ${err instanceof Error ? err.message : String(err)}`
    );
  }

  return result;
}

async function ingestItem(
  item: {
    source_type: string;
    source_url: string;
    title: string;
    summary: string;
    tags?: string;
    published_at?: string;
  },
  result: IngestResult
): Promise<void> {
  // Dedup by source_url
  const existing = getKnowledgeItemByUrl(item.source_url);
  if (existing) {
    result.skipped++;
    return;
  }

  try {
    await insertKnowledgeItem({
      source_type: item.source_type,
      source_url: item.source_url,
      title: item.title,
      summary: item.summary,
      tags: item.tags,
      published_at: item.published_at,
    });
    result.added++;
  } catch (err) {
    // Handle UNIQUE constraint violation (race condition)
    if (err instanceof Error && err.message.includes("UNIQUE")) {
      result.skipped++;
    } else {
      result.errors.push(
        `Insert error: ${err instanceof Error ? err.message : String(err)}`
      );
    }
  }
}
