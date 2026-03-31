"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { cn } from "@/lib/utils";
import { useDocumentStore, type DocumentItem } from "@/stores/document-store";
import { useEditorStore } from "@/stores/editor-store";
import ConfirmDialog from "@/components/ConfirmDialog";

function DocumentRow({
  doc,
  isActive,
  onSelect,
  onDelete,
}: {
  doc: DocumentItem;
  isActive: boolean;
  onSelect: () => void;
  onDelete: () => void;
}) {
  const [confirmDelete, setConfirmDelete] = useState(false);

  return (
    <div
      onClick={onSelect}
      role="listitem"
      className={cn(
        "group flex items-start gap-2 px-3 py-2 rounded-md cursor-pointer transition-colors",
        isActive
          ? "bg-accent/10 text-accent"
          : "hover:bg-muted text-foreground"
      )}
    >
      <svg
        width="14"
        height="14"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="mt-0.5 shrink-0 opacity-50"
      >
        <path d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2z" />
        <polyline points="14 2 14 8 20 8" />
      </svg>
      <div className="flex-1 min-w-0">
        <div className="text-xs font-medium truncate">
          {doc.title || "Untitled"}
        </div>
        <div className="text-[10px] text-muted-foreground mt-0.5">
          {doc.word_count} words
          <span className="mx-1">·</span>
          {formatRelativeTime(doc.updated_at)}
        </div>
        {doc.tags && (
          <div className="flex flex-wrap gap-1 mt-1">
            {doc.tags.split(",").filter(Boolean).map((tag) => (
              <span
                key={tag}
                className="text-[9px] px-1.5 py-0 rounded-full"
                style={{
                  background: "var(--accent-light)",
                  color: "var(--accent)",
                }}
              >
                {tag.trim()}
              </span>
            ))}
          </div>
        )}
      </div>
      {/* Delete button */}
      <button
        onClick={(e) => {
          e.stopPropagation();
          if (confirmDelete) {
            onDelete();
            setConfirmDelete(false);
          } else {
            setConfirmDelete(true);
            setTimeout(() => setConfirmDelete(false), 3000);
          }
        }}
        className={cn(
          "opacity-0 group-hover:opacity-100 shrink-0 w-5 h-5 flex items-center justify-center rounded transition-all",
          confirmDelete
            ? "opacity-100 text-red-500 bg-red-500/10"
            : "text-muted-foreground hover:text-foreground hover:bg-muted"
        )}
        title={confirmDelete ? "Click again to confirm" : "Delete"}
        aria-label={confirmDelete ? "Confirm delete" : "Delete document"}
      >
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
          <polyline points="3 6 5 6 21 6" />
          <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
        </svg>
      </button>
    </div>
  );
}

export default function DocumentSidebar() {
  const {
    documents,
    isLoading,
    searchQuery,
    setSearchQuery,
    fetchDocuments,
    createNewDocument,
    deleteDocumentById,
  } = useDocumentStore();

  const { documentId, setDocumentId, resetEditor, isDirty } = useEditorStore();
  const searchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [localSearch, setLocalSearch] = useState("");
  const [pendingDocId, setPendingDocId] = useState<string | null>(null);

  // Fetch on mount
  useEffect(() => {
    fetchDocuments();
  }, [fetchDocuments]);

  // Debounced search
  const handleSearchChange = useCallback(
    (value: string) => {
      setLocalSearch(value);
      if (searchTimerRef.current) clearTimeout(searchTimerRef.current);
      searchTimerRef.current = setTimeout(() => {
        setSearchQuery(value);
        fetchDocuments();
      }, 300);
    },
    [setSearchQuery, fetchDocuments]
  );

  const handleCreateNew = useCallback(async () => {
    const newId = await createNewDocument();
    if (newId) {
      resetEditor();
      setDocumentId(newId);
      // Trigger content reload via Zustand store (P2-13: replaces CustomEvent)
      useEditorStore.getState().loadDocumentById(newId);
    }
  }, [createNewDocument, resetEditor, setDocumentId]);

  const doSwitch = useCallback(
    (id: string) => {
      resetEditor();
      // Load document via Zustand store (P2-13: replaces CustomEvent)
      useEditorStore.getState().loadDocumentById(id);
    },
    [resetEditor]
  );

  const handleSelect = useCallback(
    (id: string) => {
      if (id === documentId) return;
      if (isDirty) {
        setPendingDocId(id);
        return;
      }
      doSwitch(id);
    },
    [documentId, isDirty, doSwitch]
  );

  const saveAndSwitch = useCallback(async () => {
    const state = useEditorStore.getState();
    if (state.documentId && state.isDirty) {
      try {
        const titleMatch = state.content.match(/<h1[^>]*>(.*?)<\/h1>/);
        const title = titleMatch
          ? titleMatch[1].replace(/<[^>]*>/g, "")
          : "";
        await fetch(`/api/documents/${state.documentId}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            content: state.content,
            title,
            wordCount: state.wordCount,
          }),
        }).then((res) => {
          if (!res.ok) throw new Error("Failed to save document");
        });
        state.markSaved();
      } catch (error) {
        console.error("Save before switch failed:", error);
      }
    }
    if (pendingDocId) {
      doSwitch(pendingDocId);
    }
    setPendingDocId(null);
  }, [pendingDocId, doSwitch]);

  const handleDelete = useCallback(
    async (id: string) => {
      const success = await deleteDocumentById(id);
      if (success && id === documentId) {
        // If we deleted the active document, switch to the first remaining
        const remaining = documents.filter((d) => d.id !== id);
        if (remaining.length > 0) {
          doSwitch(remaining[0].id);
        } else {
          handleCreateNew();
        }
      }
    },
    [deleteDocumentById, documentId, documents, doSwitch, handleCreateNew]
  );

  return (
    <div
      className="w-56 flex flex-col border-r shrink-0 h-full animate-sidebar-in"
      style={{
        borderColor: "var(--toolbar-border)",
        background: "var(--toolbar-bg)",
      }}
      data-toolbar
      role="navigation"
      aria-label="Document navigation"
    >
      {/* Header */}
      <div className="flex items-center justify-between px-3 py-2 border-b" style={{ borderColor: "var(--toolbar-border)" }}>
        <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
          Documents
        </span>
        <button
          onClick={handleCreateNew}
          className="w-6 h-6 flex items-center justify-center rounded hover:bg-muted text-muted-foreground hover:text-foreground transition-colors"
          title="New document"
          aria-label="New document"
        >
          <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <line x1="12" y1="5" x2="12" y2="19" />
            <line x1="5" y1="12" x2="19" y2="12" />
          </svg>
        </button>
      </div>

      {/* Search */}
      <div className="px-3 py-2">
        <div className="relative">
          <svg
            width="12"
            height="12"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="absolute left-2 top-1/2 -translate-y-1/2 text-muted-foreground"
          >
            <circle cx="11" cy="11" r="8" />
            <line x1="21" y1="21" x2="16.65" y2="16.65" />
          </svg>
          <input
            type="text"
            value={localSearch}
            onChange={(e) => handleSearchChange(e.target.value)}
            placeholder="Search..."
            className="w-full text-xs pl-7 pr-2 py-1.5 rounded border bg-background"
            style={{ borderColor: "var(--border)" }}
          />
        </div>
      </div>

      {/* Document list */}
      <div className="flex-1 overflow-y-auto px-2 pb-2 space-y-0.5" role="list">
        {isLoading && documents.length === 0 ? (
          <div className="text-center py-4 text-xs text-muted-foreground animate-pulse">
            Loading...
          </div>
        ) : documents.length === 0 ? (
          <div className="text-center py-4 text-xs text-muted-foreground">
            {searchQuery ? "No results" : "No documents"}
          </div>
        ) : (
          documents.map((doc) => (
            <DocumentRow
              key={doc.id}
              doc={doc}
              isActive={doc.id === documentId}
              onSelect={() => handleSelect(doc.id)}
              onDelete={() => handleDelete(doc.id)}
            />
          ))
        )}
      </div>

      <ConfirmDialog
        open={pendingDocId !== null}
        title="Unsaved changes"
        message="The current document has unsaved changes. What would you like to do?"
        confirmLabel="Discard & switch"
        cancelLabel="Cancel"
        variant="warning"
        altAction={{
          label: "Save & switch",
          onClick: saveAndSwitch,
        }}
        onConfirm={() => {
          doSwitch(pendingDocId!);
          setPendingDocId(null);
        }}
        onCancel={() => setPendingDocId(null)}
      />
    </div>
  );
}

function formatRelativeTime(isoDate: string): string {
  const now = Date.now();
  const then = new Date(isoDate).getTime();
  const diff = now - then;

  const minute = 60_000;
  const hour = 60 * minute;
  const day = 24 * hour;

  if (diff < minute) return "just now";
  if (diff < hour) return `${Math.floor(diff / minute)}m ago`;
  if (diff < day) return `${Math.floor(diff / hour)}h ago`;
  if (diff < 7 * day) return `${Math.floor(diff / day)}d ago`;
  return new Date(isoDate).toLocaleDateString();
}
