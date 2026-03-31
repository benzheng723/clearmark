"use client";

import { useState, useCallback } from "react";
import { useEditorStore } from "@/stores/editor-store";
import { showToast } from "@/stores/toast-store";
import { cn } from "@/lib/utils";

interface Insight {
  category: "research" | "best-practice" | "pattern" | "open-source" | "pitfall";
  title: string;
  summary: string;
  relevance: string;
  source: string;
  confidence: "high" | "medium";
}

interface KnowledgeResult {
  insights: Insight[];
  topicSummary: string;
}

interface LibraryItem {
  id: number;
  title: string;
  summary: string;
  source_type: string;
  source_url: string;
  collected_at: string;
}

type TabId = "library" | "discover";

const categoryMeta: Record<
  string,
  { label: string; color: string; icon: string }
> = {
  research: {
    label: "Research",
    color:
      "bg-indigo-100 text-indigo-700 dark:bg-indigo-900 dark:text-indigo-300",
    icon: "M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253",
  },
  "best-practice": {
    label: "Best Practice",
    color:
      "bg-green-100 text-green-700 dark:bg-green-900 dark:text-green-300",
    icon: "M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z",
  },
  pattern: {
    label: "Pattern",
    color:
      "bg-purple-100 text-purple-700 dark:bg-purple-900 dark:text-purple-300",
    icon: "M4 5a1 1 0 011-1h14a1 1 0 011 1v2a1 1 0 01-1 1H5a1 1 0 01-1-1V5zM4 13a1 1 0 011-1h6a1 1 0 011 1v6a1 1 0 01-1 1H5a1 1 0 01-1-1v-6zM16 13a1 1 0 011-1h2a1 1 0 011 1v6a1 1 0 01-1 1h-2a1 1 0 01-1-1v-6z",
  },
  "open-source": {
    label: "Open Source",
    color:
      "bg-orange-100 text-orange-700 dark:bg-orange-900 dark:text-orange-300",
    icon: "M10 20l4-16m4 4l4 4-4 4M6 16l-4-4 4-4",
  },
  pitfall: {
    label: "Pitfall",
    color: "bg-red-100 text-red-700 dark:bg-red-900 dark:text-red-300",
    icon: "M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z",
  },
};

const SOURCE_TYPES = [
  { value: "", label: "All" },
  { value: "arxiv", label: "arXiv" },
  { value: "rss", label: "RSS" },
  { value: "github", label: "GitHub" },
];

function InsightCard({
  insight,
  onDismiss,
}: {
  insight: Insight;
  onDismiss: () => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const meta = categoryMeta[insight.category] || categoryMeta.pattern;

  return (
    <div
      className="rounded-lg border p-3 space-y-2 hover:border-accent/30 transition-colors"
      style={{ borderColor: "var(--border)" }}
    >
      <div className="flex items-start gap-2">
        <svg
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="mt-0.5 shrink-0"
          style={{ color: "var(--accent)" }}
        >
          <path d={meta.icon} />
        </svg>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span
              className={`text-[10px] font-semibold px-1.5 py-0.5 rounded ${meta.color}`}
            >
              {meta.label}
            </span>
            {insight.confidence === "high" && (
              <span className="text-[10px] text-green-600 dark:text-green-400">
                High confidence
              </span>
            )}
          </div>
          <h5 className="text-sm font-medium mt-1">{insight.title}</h5>
        </div>
      </div>

      <p className="text-xs text-muted-foreground">{insight.relevance}</p>

      {expanded && (
        <div className="space-y-1.5 pt-1">
          <p className="text-xs">{insight.summary}</p>
          <p className="text-[11px] text-muted-foreground">
            <span className="font-medium">Source: </span>
            {insight.source}
          </p>
        </div>
      )}

      <div className="flex items-center gap-2 pt-0.5">
        <button
          onClick={() => setExpanded(!expanded)}
          className="text-xs text-accent hover:underline"
        >
          {expanded ? "Less" : "More"}
        </button>
        <button
          onClick={onDismiss}
          className="text-xs text-muted-foreground hover:text-foreground"
        >
          Dismiss
        </button>
      </div>
    </div>
  );
}

function LibraryTab() {
  const [items, setItems] = useState<LibraryItem[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [sourceFilter, setSourceFilter] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [ingestSource, setIngestSource] = useState<"arxiv" | "rss" | "github">("arxiv");
  const [ingestConfig, setIngestConfig] = useState("");
  const [ingesting, setIngesting] = useState(false);
  const [ingestResult, setIngestResult] = useState<string | null>(null);

  const search = useCallback(async () => {
    setIsLoading(true);
    try {
      const params = new URLSearchParams();
      if (searchQuery) params.set("q", searchQuery);
      if (sourceFilter) params.set("source_type", sourceFilter);
      const res = await fetch(`/api/knowledge/search?${params}`);
      if (!res.ok) throw new Error("Knowledge search failed");
      const data = await res.json();
      setItems(data.items || []);
    } catch (error) {
      console.error("Knowledge search error:", error);
      showToast({ type: "error", message: "Knowledge search failed" });
    } finally {
      setIsLoading(false);
    }
  }, [searchQuery, sourceFilter]);

  const ingest = useCallback(async () => {
    if (ingesting) return;
    setIngesting(true);
    setIngestResult(null);
    try {
      const config: Record<string, string | number> = {};
      if (ingestSource === "arxiv") {
        config.keywords = ingestConfig || "machine learning";
        config.maxResults = 10;
      } else if (ingestSource === "rss") {
        config.feedUrl = ingestConfig;
      } else {
        config.language = ingestConfig || "typescript";
      }

      const res = await fetch("/api/knowledge/ingest", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ source: ingestSource, config }),
      });
      if (!res.ok) throw new Error("Ingest request failed");
      const data = await res.json();
      if (data.result) {
        setIngestResult(`+${data.result.added} added, ${data.result.skipped} skipped`);
        search();
      }
    } catch (error) {
      console.error("Ingest error:", error);
      setIngestResult("Ingest failed");
    } finally {
      setIngesting(false);
    }
  }, [ingestSource, ingestConfig, ingesting, search]);

  return (
    <div className="space-y-3">
      {/* Search bar */}
      <div className="flex gap-2">
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && search()}
          placeholder="Search knowledge base..."
          className="flex-1 text-xs px-2 py-1.5 rounded border bg-background"
          style={{ borderColor: "var(--border)" }}
        />
        <button
          onClick={search}
          disabled={isLoading}
          className="text-xs px-2 py-1.5 rounded-md bg-accent text-white hover:bg-accent/90 disabled:opacity-50 transition-colors"
        >
          {isLoading ? "..." : "Search"}
        </button>
      </div>

      {/* Source filter chips */}
      <div className="flex gap-1.5">
        {SOURCE_TYPES.map((st) => (
          <button
            key={st.value}
            onClick={() => { setSourceFilter(st.value); }}
            className={cn(
              "text-[11px] px-2 py-0.5 rounded-full border transition-colors",
              sourceFilter === st.value
                ? "bg-accent text-white border-accent"
                : "hover:bg-muted"
            )}
            style={sourceFilter !== st.value ? { borderColor: "var(--border)" } : undefined}
          >
            {st.label}
          </button>
        ))}
      </div>

      {/* Ingest section */}
      <div className="rounded-lg border p-3 space-y-2" style={{ borderColor: "var(--border)" }}>
        <div className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">
          Collect Data
        </div>
        <div className="flex gap-1.5">
          {(["arxiv", "rss", "github"] as const).map((s) => (
            <button
              key={s}
              onClick={() => setIngestSource(s)}
              className={cn(
                "text-[11px] px-2 py-0.5 rounded-full border transition-colors",
                ingestSource === s ? "bg-accent text-white border-accent" : "hover:bg-muted"
              )}
              style={ingestSource !== s ? { borderColor: "var(--border)" } : undefined}
            >
              {s === "arxiv" ? "arXiv" : s === "rss" ? "RSS" : "GitHub"}
            </button>
          ))}
        </div>
        <input
          type="text"
          value={ingestConfig}
          onChange={(e) => setIngestConfig(e.target.value)}
          placeholder={
            ingestSource === "arxiv"
              ? "Keywords (e.g. machine learning)"
              : ingestSource === "rss"
                ? "Feed URL"
                : "Language (e.g. typescript)"
          }
          className="w-full text-xs px-2 py-1.5 rounded border bg-background"
          style={{ borderColor: "var(--border)" }}
        />
        <button
          onClick={ingest}
          disabled={ingesting}
          className="w-full text-xs py-1.5 rounded-md bg-accent text-white hover:bg-accent/90 disabled:opacity-50 transition-colors"
        >
          {ingesting ? "Collecting..." : "Collect"}
        </button>
        {ingestResult && (
          <div className="text-[10px] text-muted-foreground">{ingestResult}</div>
        )}
      </div>

      {/* Results */}
      {isLoading && (
        <div className="text-center py-4 text-xs text-muted-foreground animate-pulse">
          Searching...
        </div>
      )}

      {!isLoading && items.length === 0 && (
        <div className="text-center py-4 text-xs text-muted-foreground">
          No items yet. Use &quot;Collect Data&quot; to populate your knowledge base.
        </div>
      )}

      {!isLoading && items.length > 0 && (
        <div className="space-y-2">
          {items.map((item) => (
            <div
              key={item.id}
              className="rounded-lg border p-3 space-y-1 hover:border-accent/30 transition-colors"
              style={{ borderColor: "var(--border)" }}
            >
              <div className="flex items-center gap-2">
                <span className={cn(
                  "text-[10px] font-semibold px-1.5 py-0.5 rounded",
                  item.source_type === "arxiv" && "bg-indigo-100 text-indigo-700 dark:bg-indigo-900 dark:text-indigo-300",
                  item.source_type === "rss" && "bg-orange-100 text-orange-700 dark:bg-orange-900 dark:text-orange-300",
                  item.source_type === "github" && "bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300",
                )}>
                  {item.source_type}
                </span>
              </div>
              <h5 className="text-xs font-medium">{item.title}</h5>
              <p className="text-[11px] text-muted-foreground line-clamp-2">{item.summary}</p>
              {item.source_url && (
                <a
                  href={item.source_url}
                  target="_blank"
                  rel="noreferrer"
                  className="text-[10px] text-accent hover:underline"
                >
                  View source
                </a>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function DiscoverTab() {
  const { content } = useEditorStore();
  const [result, setResult] = useState<KnowledgeResult | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [dismissed, setDismissed] = useState<Set<number>>(new Set());
  const [filter, setFilter] = useState<string | null>(null);

  const discover = useCallback(async () => {
    if (!content?.trim() || isLoading) return;

    setIsLoading(true);
    setDismissed(new Set());
    setFilter(null);
    try {
      const res = await fetch("/api/ai/knowledge", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content }),
      });
      const data = await res.json();
      if (data.result) {
        setResult(data.result);
      }
    } catch (error) {
      console.error("Knowledge discovery error:", error);
    } finally {
      setIsLoading(false);
    }
  }, [content, isLoading]);

  const visibleInsights = result?.insights.filter(
    (_, i) =>
      !dismissed.has(i) && (!filter || result.insights[i].category === filter)
  );

  const categories = result
    ? [...new Set(result.insights.map((i) => i.category))]
    : [];

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <button
          onClick={discover}
          disabled={isLoading || !content?.trim()}
          className="text-xs px-3 py-1.5 rounded-md bg-accent text-white hover:bg-accent/90 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
        >
          {isLoading ? "Discovering..." : "Discover"}
        </button>
      </div>

      {result?.topicSummary && !isLoading && (
        <div
          className="text-xs p-2.5 rounded-md"
          style={{ background: "var(--muted)" }}
        >
          {result.topicSummary}
        </div>
      )}

      {categories.length > 1 && !isLoading && (
        <div className="flex flex-wrap gap-1.5">
          <button
            onClick={() => setFilter(null)}
            className={`text-[11px] px-2 py-0.5 rounded-full border transition-colors ${
              filter === null
                ? "bg-accent text-white border-accent"
                : "border-border hover:bg-muted"
            }`}
            style={filter !== null ? { borderColor: "var(--border)" } : undefined}
          >
            All ({result!.insights.filter((_, i) => !dismissed.has(i)).length})
          </button>
          {categories.map((cat) => {
            const meta = categoryMeta[cat];
            const count = result!.insights.filter(
              (ins, i) => ins.category === cat && !dismissed.has(i)
            ).length;
            if (count === 0) return null;
            return (
              <button
                key={cat}
                onClick={() => setFilter(filter === cat ? null : cat)}
                className={`text-[11px] px-2 py-0.5 rounded-full border transition-colors ${
                  filter === cat
                    ? "bg-accent text-white border-accent"
                    : "border-border hover:bg-muted"
                }`}
                style={filter !== cat ? { borderColor: "var(--border)" } : undefined}
              >
                {meta?.label || cat} ({count})
              </button>
            );
          })}
        </div>
      )}

      {!result && !isLoading && (
        <div className="text-center py-8 text-sm text-muted-foreground">
          Click &quot;Discover&quot; to find relevant knowledge
          <br />
          <span className="text-xs">
            Related research, best practices, patterns & more
          </span>
        </div>
      )}

      {isLoading && (
        <div className="text-center py-8 text-sm text-muted-foreground animate-pulse">
          Discovering related knowledge...
        </div>
      )}

      {visibleInsights && visibleInsights.length > 0 && !isLoading && (
        <div className="space-y-3">
          {result!.insights.map((insight, i) => {
            if (dismissed.has(i)) return null;
            if (filter && insight.category !== filter) return null;
            return (
              <InsightCard
                key={i}
                insight={insight}
                onDismiss={() =>
                  setDismissed((prev) => new Set([...prev, i]))
                }
              />
            );
          })}
        </div>
      )}

      {result &&
        !isLoading &&
        visibleInsights &&
        visibleInsights.length === 0 && (
          <div className="text-center py-6 text-sm text-muted-foreground">
            No insights to show.
            <br />
            <button
              onClick={() => setDismissed(new Set())}
              className="text-accent hover:underline text-xs mt-1"
            >
              Reset dismissed
            </button>
          </div>
        )}
    </div>
  );
}

export default function KnowledgePanel() {
  const [activeTab, setActiveTab] = useState<TabId>("library");

  return (
    <div className="p-4 space-y-4" role="complementary" aria-label="Knowledge base">
      {/* Header */}
      <h3 className="font-semibold text-sm">Knowledge</h3>

      {/* Tab bar */}
      <div className="flex border-b" style={{ borderColor: "var(--border)" }}>
        {([
          { id: "library" as TabId, label: "Library" },
          { id: "discover" as TabId, label: "AI Discover" },
        ]).map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={cn(
              "flex-1 text-xs py-2 border-b-2 transition-colors",
              activeTab === tab.id
                ? "border-accent text-accent font-medium"
                : "border-transparent text-muted-foreground hover:text-foreground"
            )}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Tab content */}
      {activeTab === "library" ? <LibraryTab /> : <DiscoverTab />}
    </div>
  );
}
