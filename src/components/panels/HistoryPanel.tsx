"use client";

import { useState, useEffect, useCallback } from "react";
import { useEditorStore } from "@/stores/editor-store";
import { showToast } from "@/stores/toast-store";
import { cn } from "@/lib/utils";
import ConfirmDialog from "@/components/ConfirmDialog";

interface Snapshot {
  id: string;
  document_id: string;
  content: string;
  title: string;
  word_count: number;
  snapshot_type: "auto" | "manual";
  snapshot_at: string;
}

interface DiffLine {
  type: "added" | "removed" | "unchanged";
  content: string;
}

export default function HistoryPanel() {
  const { documentId, content } = useEditorStore();
  const [snapshots, setSnapshots] = useState<Snapshot[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [diff, setDiff] = useState<DiffLine[] | null>(null);
  const [diffLoading, setDiffLoading] = useState(false);
  const [rollbackMsg, setRollbackMsg] = useState<string | null>(null);
  const [rollbackTarget, setRollbackTarget] = useState<{ id: string; snapshotAt: string } | null>(null);

  const fetchHistory = useCallback(async () => {
    if (!documentId) return;
    setIsLoading(true);
    try {
      const res = await fetch(`/api/documents/${documentId}/history`);
      if (!res.ok) throw new Error("Failed to fetch history");
      const data = await res.json();
      setSnapshots(data.snapshots || []);
    } catch (error) {
      console.error("Failed to fetch history:", error);
      showToast({ type: "error", message: "Failed to load version history" });
    } finally {
      setIsLoading(false);
    }
  }, [documentId]);

  useEffect(() => {
    fetchHistory();
  }, [fetchHistory]);

  const handleCreateSnapshot = useCallback(async () => {
    if (!documentId) return;
    try {
      const snapshotRes = await fetch(`/api/documents/${documentId}/snapshot`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: "manual" }),
      });
      if (!snapshotRes.ok) throw new Error("Failed to create snapshot");
      fetchHistory();
    } catch (error) {
      console.error("Failed to create snapshot:", error);
    }
  }, [documentId, fetchHistory]);

  const handleSelectSnapshot = useCallback(
    async (snapshot: Snapshot) => {
      if (selectedId === snapshot.id) {
        setSelectedId(null);
        setDiff(null);
        return;
      }
      setSelectedId(snapshot.id);
      setDiffLoading(true);

      // Compute diff client-side using simple line comparison
      try {
        const { computeDiff } = await import("@/lib/diff");
        // Strip HTML tags for diff comparison
        const stripHtml = (html: string) =>
          html.replace(/<[^>]*>/g, "").replace(/&nbsp;/g, " ");
        const oldText = stripHtml(snapshot.content);
        const newText = stripHtml(content);
        const result = computeDiff(oldText, newText);
        setDiff(result);
      } catch {
        setDiff(null);
      } finally {
        setDiffLoading(false);
      }
    },
    [selectedId, content]
  );

  const handleRollback = useCallback(
    async (snapshotId: string) => {
      if (!documentId) return;
      setRollbackMsg(null);
      try {
        const res = await fetch(`/api/documents/${documentId}/rollback`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ snapshotId }),
        });
        if (res.ok) {
          setRollbackMsg("Restored successfully");
          // Reload document in editor via Zustand store (P2-13: replaces CustomEvent)
          useEditorStore.getState().loadDocumentById(documentId);
          fetchHistory();
          setTimeout(() => setRollbackMsg(null), 2000);
        }
      } catch (error) {
        console.error("Rollback failed:", error);
        setRollbackMsg("Rollback failed");
        showToast({ type: "error", message: "Rollback failed. Please try again." });
      }
    },
    [documentId, fetchHistory]
  );

  return (
    <div className="p-4 space-y-4" role="complementary" aria-label="Version history">
      {/* Header */}
      <div className="flex items-center justify-between">
        <h3 className="font-semibold text-sm">Version History</h3>
        <button
          onClick={handleCreateSnapshot}
          disabled={!documentId}
          className="text-xs px-3 py-1.5 rounded-md bg-accent text-white hover:bg-accent/90 disabled:opacity-50 transition-colors"
        >
          Save Snapshot
        </button>
      </div>

      {rollbackMsg && (
        <div
          className="text-xs px-3 py-2 rounded-md"
          style={{ background: "var(--accent-light)", color: "var(--accent)" }}
        >
          {rollbackMsg}
        </div>
      )}

      {/* Loading */}
      {isLoading && (
        <div className="text-center py-8 text-sm text-muted-foreground animate-pulse">
          Loading history...
        </div>
      )}

      {/* Empty state */}
      {!isLoading && snapshots.length === 0 && (
        <div className="text-center py-8 text-sm text-muted-foreground">
          No snapshots yet
          <br />
          <span className="text-xs">
            Click &quot;Save Snapshot&quot; to create one
          </span>
        </div>
      )}

      {/* Snapshot list */}
      {!isLoading && snapshots.length > 0 && (
        <div className="space-y-2">
          {snapshots.map((snap) => (
            <div key={snap.id}>
              <div
                onClick={() => handleSelectSnapshot(snap)}
                className={cn(
                  "rounded-lg border p-3 cursor-pointer transition-colors hover:border-accent/30",
                  selectedId === snap.id
                    ? "border-accent/50 bg-accent/5"
                    : ""
                )}
                style={{
                  borderColor:
                    selectedId === snap.id ? undefined : "var(--border)",
                }}
              >
                <div className="flex items-center gap-2">
                  <span
                    className={cn(
                      "text-[10px] font-semibold px-1.5 py-0.5 rounded",
                      snap.snapshot_type === "manual"
                        ? "bg-blue-100 text-blue-700 dark:bg-blue-900 dark:text-blue-300"
                        : "bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-400"
                    )}
                  >
                    {snap.snapshot_type === "manual" ? "Manual" : "Auto"}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {formatDateTime(snap.snapshot_at)}
                  </span>
                </div>
                <div className="text-xs mt-1.5 truncate">
                  {snap.title || "Untitled"}
                </div>
                <div className="text-[10px] text-muted-foreground mt-0.5">
                  {snap.word_count} words
                </div>
              </div>

              {/* Diff view */}
              {selectedId === snap.id && (
                <div className="mt-2 space-y-2">
                  {diffLoading ? (
                    <div className="text-xs text-muted-foreground animate-pulse px-2">
                      Computing diff...
                    </div>
                  ) : diff ? (
                    <>
                      <div className="text-[10px] text-muted-foreground px-2">
                        {diff.filter((l) => l.type === "added").length} added,{" "}
                        {diff.filter((l) => l.type === "removed").length}{" "}
                        removed
                      </div>
                      <div
                        className="max-h-48 overflow-y-auto rounded border text-[11px] font-mono"
                        style={{ borderColor: "var(--border)" }}
                      >
                        {diff
                          .filter((l) => l.type !== "unchanged")
                          .slice(0, 100)
                          .map((line, i) => (
                            <div
                              key={i}
                              className={cn(
                                "px-2 py-0.5",
                                line.type === "added" && "diff-added",
                                line.type === "removed" && "diff-removed"
                              )}
                            >
                              <span className="select-none opacity-50 mr-2">
                                {line.type === "added" ? "+" : "-"}
                              </span>
                              {line.content}
                            </div>
                          ))}
                        {diff.filter((l) => l.type !== "unchanged").length >
                          100 && (
                          <div className="px-2 py-1 text-[10px] text-muted-foreground">
                            ... and{" "}
                            {diff.filter((l) => l.type !== "unchanged").length -
                              100}{" "}
                            more lines
                          </div>
                        )}
                      </div>
                    </>
                  ) : null}

                  {/* Rollback button */}
                  <button
                    onClick={() => setRollbackTarget({ id: snap.id, snapshotAt: snap.snapshot_at })}
                    className="w-full text-xs py-1.5 rounded-md border text-center hover:bg-muted transition-colors"
                    style={{ borderColor: "var(--border)" }}
                  >
                    Restore this version
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      <ConfirmDialog
        open={rollbackTarget !== null}
        title="Restore previous version?"
        message="Your current document content will be replaced with the selected version."
        detail="A snapshot of your current content will be saved automatically before restoring."
        confirmLabel="Restore"
        cancelLabel="Cancel"
        variant="warning"
        onConfirm={() => {
          if (rollbackTarget) {
            handleRollback(rollbackTarget.id);
          }
          setRollbackTarget(null);
        }}
        onCancel={() => setRollbackTarget(null)}
      />
    </div>
  );
}

function formatDateTime(isoDate: string): string {
  const d = new Date(isoDate);
  const now = new Date();
  const isToday = d.toDateString() === now.toDateString();

  const time = d.toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });

  if (isToday) return `Today ${time}`;
  return `${d.toLocaleDateString()} ${time}`;
}
