import { create } from "zustand";

interface EditorState {
  content: string;
  title: string;
  wordCount: number;
  isDirty: boolean;
  documentId: string | null;
  lastSavedAt: Date | null;
  saveFlash: boolean;

  // P2-13: Replace clearmark:content-loaded CustomEvent with store signal
  contentLoadedVersion: number;
  pendingContent: string | null;

  setContent: (content: string) => void;
  setTitle: (title: string) => void;
  setWordCount: (count: number) => void;
  markSaved: () => void;
  setDocumentId: (id: string) => void;
  resetEditor: () => void;

  // P2-13: Replace clearmark:load-document CustomEvent with store action
  loadDocumentById: (id: string) => Promise<void>;
  notifyContentLoaded: (content: string) => void;
}

export const useEditorStore = create<EditorState>((set, get) => ({
  content: "",
  title: "",
  wordCount: 0,
  isDirty: false,
  documentId: null,
  lastSavedAt: null,
  saveFlash: false,
  contentLoadedVersion: 0,
  pendingContent: null,

  setContent: (content) => set({ content, isDirty: true }),
  setTitle: (title) => set({ title }),
  setWordCount: (wordCount) => set({ wordCount }),
  markSaved: () => set({ isDirty: false, lastSavedAt: new Date(), saveFlash: true }),
  setDocumentId: (documentId) => set({ documentId }),
  resetEditor: () =>
    set({
      content: "",
      title: "",
      wordCount: 0,
      isDirty: false,
      documentId: null,
      lastSavedAt: null,
      saveFlash: false,
    }),

  loadDocumentById: async (id: string) => {
    try {
      const res = await fetch(`/api/documents/${id}`);
      if (!res.ok) throw new Error("Failed to load document");
      const data = await res.json();
      if (data.document) {
        const content = data.document.content;
        set({
          content,
          title: data.document.title || "",
          wordCount: data.document.word_count,
          documentId: data.document.id,
          isDirty: false,
          pendingContent: content,
          contentLoadedVersion: get().contentLoadedVersion + 1,
        });
      }
    } catch (error) {
      console.error("Failed to load document:", error);
    }
  },

  notifyContentLoaded: (content: string) => {
    set({
      pendingContent: content,
      contentLoadedVersion: get().contentLoadedVersion + 1,
    });
  },
}));
