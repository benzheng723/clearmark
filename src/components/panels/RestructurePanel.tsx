"use client";

import { useState, useCallback } from "react";
import { useEditorStore } from "@/stores/editor-store";
import { showToast } from "@/stores/toast-store";

interface RestructureSuggestion {
  type: "duplication" | "crossover" | "drift" | "missing";
  title: string;
  description: string;
  suggestion: string;
  affectedSections: string[];
}

interface RestructureResult {
  suggestions: RestructureSuggestion[];
  suggestedOutline: string[];
}

const typeLabels: Record<string, { label: string; color: string }> = {
  duplication: {
    label: "Duplicate",
    color: "bg-amber-100 text-amber-700 dark:bg-amber-900 dark:text-amber-300",
  },
  crossover: {
    label: "Crossover",
    color: "bg-blue-100 text-blue-700 dark:bg-blue-900 dark:text-blue-300",
  },
  drift: {
    label: "Drift",
    color: "bg-purple-100 text-purple-700 dark:bg-purple-900 dark:text-purple-300",
  },
  missing: {
    label: "Missing",
    color: "bg-red-100 text-red-700 dark:bg-red-900 dark:text-red-300",
  },
};

export default function RestructurePanel() {
  const { content } = useEditorStore();
  const [result, setResult] = useState<RestructureResult | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [dismissed, setDismissed] = useState<Set<number>>(new Set());

  const analyze = useCallback(async () => {
    if (!content?.trim() || isAnalyzing) return;

    setIsAnalyzing(true);
    setDismissed(new Set());
    try {
      const res = await fetch("/api/ai/restructure", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content }),
      });
      const data = await res.json();
      if (data.result) {
        setResult(data.result);
      }
    } catch (error) {
      console.error("Restructure error:", error);
      showToast({ type: "error", message: "Restructure analysis failed" });
    } finally {
      setIsAnalyzing(false);
    }
  }, [content, isAnalyzing]);

  const dismissSuggestion = (index: number) => {
    setDismissed((prev) => new Set([...prev, index]));
  };

  return (
    <div className="p-4 space-y-4" role="complementary" aria-label="Restructure">
      <div className="flex items-center justify-between">
        <h3 className="font-semibold text-sm">Smart Restructure</h3>
        <button
          onClick={analyze}
          disabled={isAnalyzing || !content?.trim()}
          className="text-xs px-3 py-1.5 rounded-md bg-accent text-white hover:bg-accent/90 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
        >
          {isAnalyzing ? "Analyzing..." : "Analyze"}
        </button>
      </div>

      {!result && !isAnalyzing && (
        <div className="text-center py-8 text-sm text-muted-foreground">
          Click &quot;Analyze&quot; to check document structure
        </div>
      )}

      {isAnalyzing && (
        <div className="text-center py-8 text-sm text-muted-foreground animate-pulse">
          Analyzing structure...
        </div>
      )}

      {result && !isAnalyzing && (
        <>
          {/* Suggestions */}
          <div className="space-y-3">
            <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
              Issues Found ({result.suggestions.filter((_, i) => !dismissed.has(i)).length})
            </h4>
            {result.suggestions.map((s, i) => {
              if (dismissed.has(i)) return null;
              const typeInfo = typeLabels[s.type] || typeLabels.drift;
              return (
                <div
                  key={i}
                  className="rounded-lg border p-3 space-y-2"
                  style={{ borderColor: "var(--border)" }}
                >
                  <div className="flex items-center gap-2">
                    <span
                      className={`text-[10px] font-semibold px-1.5 py-0.5 rounded ${typeInfo.color}`}
                    >
                      {typeInfo.label}
                    </span>
                    <span className="text-sm font-medium">{s.title}</span>
                  </div>
                  <p className="text-xs text-muted-foreground">{s.description}</p>
                  <p className="text-xs">
                    <span className="font-medium">Suggestion: </span>
                    {s.suggestion}
                  </p>
                  <div className="flex gap-2 pt-1">
                    <button
                      onClick={() => dismissSuggestion(i)}
                      className="text-xs px-2 py-1 rounded border hover:bg-muted transition-colors"
                      style={{ borderColor: "var(--border)" }}
                    >
                      Dismiss
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Suggested outline */}
          {result.suggestedOutline.length > 0 && (
            <div className="space-y-2">
              <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                Suggested Outline
              </h4>
              <ol className="text-sm space-y-1 list-decimal list-inside">
                {result.suggestedOutline.map((heading, i) => (
                  <li key={i} className="text-muted-foreground">
                    {heading}
                  </li>
                ))}
              </ol>
            </div>
          )}
        </>
      )}
    </div>
  );
}
