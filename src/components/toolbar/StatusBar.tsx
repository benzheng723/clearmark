"use client";

import { useEffect, useState, useRef } from "react";
import { useEditorStore } from "@/stores/editor-store";
import { usePanelStore } from "@/stores/panel-store";
import { useScoreStore } from "@/stores/score-store";
import { useAIStore } from "@/stores/ai-store";

function formatSavedTime(date: Date | null): string {
  if (!date) return "";
  const now = Date.now();
  const diff = now - date.getTime();
  const seconds = Math.floor(diff / 1000);
  if (seconds < 10) return "Saved just now";
  if (seconds < 60) return `Saved ${seconds}s ago`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `Saved ${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  return `Saved ${hours}h ago`;
}

export default function StatusBar() {
  const { wordCount, isDirty, lastSavedAt, saveFlash } = useEditorStore();
  const { isFocusMode } = usePanelStore();
  const { score, isScoring, challengeCount } = useScoreStore();
  const { copilotAnalyzing, copilotIssueCount, copilotEnabled, isCommandRunning } = useAIStore();

  const [savedText, setSavedText] = useState("");
  const [showCheckmark, setShowCheckmark] = useState(false);
  const saveFlashRef = useRef(false);

  // Update relative time display periodically
  useEffect(() => {
    const update = () => setSavedText(formatSavedTime(lastSavedAt));
    update();
    const interval = setInterval(update, 10_000);
    return () => clearInterval(interval);
  }, [lastSavedAt]);

  // Green checkmark flash on save — defer setState to avoid synchronous setState in effect
  useEffect(() => {
    if (!saveFlash || saveFlashRef.current) return;
    saveFlashRef.current = true;
    const rAF = requestAnimationFrame(() => setShowCheckmark(true));
    const timer = setTimeout(() => {
      setShowCheckmark(false);
      useEditorStore.setState({ saveFlash: false });
      saveFlashRef.current = false;
    }, 1500);
    return () => {
      cancelAnimationFrame(rAF);
      clearTimeout(timer);
      saveFlashRef.current = false;
    };
  }, [saveFlash]);

  if (isFocusMode) return null;

  const overallScore = score?.overallScore;

  return (
    <div
      className="h-8 flex items-center px-4 text-xs gap-4 border-t select-none shrink-0"
      style={{
        borderColor: "var(--toolbar-border)",
        background: "var(--toolbar-bg)",
        color: "var(--muted-foreground)",
      }}
    >
      {/* Score */}
      <div className="flex items-center gap-1.5">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M22 12h-4l-3 9L9 3l-3 9H2" />
        </svg>
        <span
          style={{
            color:
              overallScore != null
                ? overallScore >= 80
                  ? "var(--success)"
                  : overallScore >= 60
                    ? "var(--warning)"
                    : "var(--danger)"
                : undefined,
          }}
        >
          {isScoring ? "..." : overallScore != null ? overallScore : "--"}
        </span>
      </div>

      {/* Challenges */}
      <div className="flex items-center gap-1.5">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="10" />
          <path d="M12 16v-4M12 8h.01" />
        </svg>
        <span
          style={{
            color: challengeCount > 0 ? "var(--warning)" : undefined,
          }}
        >
          {challengeCount} {challengeCount === 1 ? "Challenge" : "Challenges"}
        </span>
      </div>

      {/* Copilot */}
      {copilotEnabled && (
        <div className="flex items-center gap-1.5">
          <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            style={{ opacity: copilotAnalyzing ? 0.6 : 1 }}
          >
            <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
            <circle cx="12" cy="12" r="3" />
          </svg>
          {copilotAnalyzing ? (
            <span className="flex items-center gap-1.5" style={{ color: "var(--accent)" }}>
              <span className="copilot-analyzing-indicator">
                <span className="copilot-dot" />
                <span className="copilot-dot" />
                <span className="copilot-dot" />
              </span>
              Analyzing
            </span>
          ) : (
            <span
              style={{
                color: copilotIssueCount > 0 ? "var(--info)" : undefined,
              }}
            >
              {copilotIssueCount} {copilotIssueCount === 1 ? "Issue" : "Issues"}
            </span>
          )}
        </div>
      )}

      {/* AI command running indicator */}
      {isCommandRunning && (
        <div className="flex items-center gap-1.5" style={{ color: "var(--accent)" }}>
          <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="ai-spin"
          >
            <path d="M21 12a9 9 0 1 1-6.219-8.56" />
          </svg>
          <span>AI writing...</span>
        </div>
      )}

      <div className="w-px h-4 bg-border" />

      {/* Format status */}
      <div className="flex items-center gap-1.5">
        <span className="text-green-600 dark:text-green-400">Markdown</span>
      </div>

      <div className="flex-1" />

      {/* Save indicator */}
      {isDirty ? (
        <div className="flex items-center gap-1">
          <div className="w-1.5 h-1.5 rounded-full bg-amber-400" />
          <span>Unsaved</span>
        </div>
      ) : savedText ? (
        <div className="flex items-center gap-1">
          {showCheckmark ? (
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="#22c55e"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="save-checkmark"
            >
              <polyline points="20 6 9 17 4 12" />
            </svg>
          ) : (
            <svg
              width="12"
              height="12"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <polyline points="20 6 9 17 4 12" />
            </svg>
          )}
          <span style={showCheckmark ? { color: "#22c55e", transition: "color 0.3s" } : undefined}>
            {savedText}
          </span>
        </div>
      ) : null}

      {/* Word count */}
      <div>{wordCount.toLocaleString()} words</div>
    </div>
  );
}
