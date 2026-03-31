import { create } from "zustand";
import { showToast } from "@/stores/toast-store";

export interface DocumentItem {
  id: string;
  title: string;
  tags: string;
  word_count: number;
  updated_at: string;
}

interface PendingDeletion {
  id: string;
  timer: ReturnType<typeof setTimeout>;
  toastId: string;
}

interface DocumentListState {
  documents: DocumentItem[];
  total: number;
  isLoading: boolean;
  searchQuery: string;
  activeTag: string;
  pendingDeletions: Map<string, PendingDeletion>;

  setSearchQuery: (q: string) => void;
  setActiveTag: (tag: string) => void;
  fetchDocuments: () => Promise<void>;
  createNewDocument: () => Promise<string | null>;
  deleteDocumentById: (id: string) => Promise<boolean>;
}

export const useDocumentStore = create<DocumentListState>((set, get) => ({
  documents: [],
  total: 0,
  isLoading: false,
  searchQuery: "",
  activeTag: "",
  pendingDeletions: new Map(),

  setSearchQuery: (searchQuery) => set({ searchQuery }),
  setActiveTag: (activeTag) => set({ activeTag }),

  fetchDocuments: async () => {
    set({ isLoading: true });
    try {
      const { searchQuery, activeTag } = get();
      const params = new URLSearchParams();
      if (searchQuery) params.set("search", searchQuery);
      if (activeTag) params.set("tag", activeTag);
      params.set("limit", "50");

      const res = await fetch(`/api/documents?${params}`);
      if (!res.ok) throw new Error("Failed to fetch documents");
      const data = await res.json();
      // Filter out documents that are pending deletion
      const { pendingDeletions } = get();
      const filtered = (data.documents ?? []).filter(
        (doc: DocumentItem) => !pendingDeletions.has(doc.id)
      );
      set({
        documents: filtered,
        total: data.total ?? 0,
      });
    } catch (error) {
      console.error("Failed to fetch documents:", error);
    } finally {
      set({ isLoading: false });
    }
  },

  createNewDocument: async () => {
    try {
      const res = await fetch("/api/documents", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: "", content: "" }),
      });
      if (!res.ok) throw new Error("Failed to create document");
      const data = await res.json();
      if (data.document?.id) {
        await get().fetchDocuments();
        return data.document.id;
      }
      return null;
    } catch (error) {
      console.error("Failed to create document:", error);
      return null;
    }
  },

  deleteDocumentById: async (id: string) => {
    try {
      // Soft delete: remove from UI immediately but delay the real deletion
      const { documents, pendingDeletions } = get();

      // If already pending deletion, skip
      if (pendingDeletions.has(id)) return true;

      // Remove from visible document list immediately
      set({
        documents: documents.filter((d) => d.id !== id),
      });

      // Set up the deferred real deletion
      let cancelled = false;

      const timer = setTimeout(async () => {
        if (cancelled) return;
        try {
          const delRes = await fetch(`/api/documents/${id}`, { method: "DELETE" });
          if (!delRes.ok) console.error("Delete request failed:", delRes.status);
        } catch (error) {
          console.error("Failed to permanently delete document:", error);
        }
        // Clean up pending deletion entry
        const updated = new Map(get().pendingDeletions);
        updated.delete(id);
        set({ pendingDeletions: updated });
      }, 5000);

      // Show toast with Undo action
      const toastId = showToast({
        type: "info",
        message: "Document deleted",
        duration: 5500,
        action: {
          label: "Undo",
          onClick: () => {
            // Cancel the deletion
            cancelled = true;
            clearTimeout(timer);
            // Remove from pending deletions
            const updated = new Map(get().pendingDeletions);
            updated.delete(id);
            set({ pendingDeletions: updated });
            // Re-fetch to restore the document in the list
            get().fetchDocuments();
          },
        },
      });

      // Track the pending deletion
      const updated = new Map(pendingDeletions);
      updated.set(id, { id, timer, toastId });
      set({ pendingDeletions: updated });

      return true;
    } catch (error) {
      console.error("Failed to delete document:", error);
      showToast({ type: "error", message: "Failed to delete document" });
      return false;
    }
  },
}));
