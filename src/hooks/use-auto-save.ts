import { useEffect, useRef, useCallback } from "react";
import { useEditorStore } from "@/stores/editor-store";
import { showToast } from "@/stores/toast-store";

export function useAutoSave() {
  const { content, wordCount, isDirty, documentId, markSaved, setDocumentId, setTitle } =
    useEditorStore();
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const initializedRef = useRef(false);
  const saveCountRef = useRef(0);

  // Load or create document on mount
  useEffect(() => {
    if (initializedRef.current) return;
    initializedRef.current = true;

    (async () => {
      try {
        // Check onboarding status
        let onboardingCompleted = false;
        try {
          const settingsRes = await fetch("/api/settings");
          if (settingsRes.ok) {
            const settingsData = await settingsRes.json();
            onboardingCompleted = settingsData.settings?.onboarding_completed === "true";
          }
        } catch {
          // Settings fetch failed, continue without onboarding check
        }

        // Try to load the latest document
        const res = await fetch("/api/documents?latest=true");
        if (!res.ok) throw new Error("Failed to fetch latest document");
        const data = await res.json();

        if (!onboardingCompleted && !data.document) {
          // First-time user: create a welcome document
          const welcomeContent = [
            "<h1>Welcome to ClearMark</h1>",
            "<p>ClearMark is your intelligent Markdown writing workspace. This guide will help you get started.</p>",
            "<h2>Main Features</h2>",
            "<ul>",
            "<li><strong>AI Writing Assistant</strong> — Type <code>/</code> in the editor to open the AI command menu. Use it to generate, rewrite, summarize, or translate text.</li>",
            "<li><strong>Knowledge Management</strong> — Collect research from arXiv, RSS feeds, and GitHub. Click the Knowledge button in the right toolbar to explore.</li>",
            "<li><strong>Writing Score</strong> — Get an AI-powered quality analysis of your document including readability, structure, and style.</li>",
            "<li><strong>Version History</strong> — Your documents are auto-saved and snapshots are created periodically so you can review or rollback changes.</li>",
            "<li><strong>Inline Copilot</strong> — Enable Copilot in the right toolbar to get real-time writing suggestions with highlighted improvements.</li>",
            "<li><strong>AI Completion</strong> — Enable AI Complete to get ghost-text suggestions as you type. Press <code>Tab</code> to accept.</li>",
            "</ul>",
            "<h2>Basic Operations</h2>",
            "<ul>",
            "<li>Type <code>/</code> to trigger AI commands (summarize, rewrite, expand, translate, and more)</li>",
            "<li><strong>Ctrl+S</strong> / <strong>Cmd+S</strong> — Save your document</li>",
            "<li>Select text and use the floating toolbar to apply formatting (bold, italic, headings, etc.)</li>",
            "<li>Use the document sidebar on the left to manage and switch between documents</li>",
            "<li>Click <strong>Export</strong> in the right toolbar to download your work as Markdown or PDF</li>",
            "</ul>",
            "<h2>Get Started</h2>",
            "<p>Start writing below or create a new document from the sidebar. Happy writing!</p>",
          ].join("");

          const createRes = await fetch("/api/documents", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              title: "Welcome to ClearMark",
              content: welcomeContent,
            }),
          });
          if (!createRes.ok) throw new Error("Failed to create welcome document");
          const createData = await createRes.json();
          if (createData.document?.id) {
            setDocumentId(createData.document.id);
            setTitle("Welcome to ClearMark");
            useEditorStore.setState({
              content: welcomeContent,
              wordCount: createData.document.word_count || 0,
              isDirty: false,
            });

            // Mark onboarding as completed
            fetch("/api/settings", {
              method: "PUT",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                settings: { onboarding_completed: "true" },
              }),
            }).catch(() => {});
          }
        } else if (data.document) {
          setDocumentId(data.document.id);
          setTitle(data.document.title || "");
          // Return content to the caller via store - Editor will read it
          useEditorStore.setState({
            content: data.document.content,
            wordCount: data.document.word_count,
            isDirty: false,
          });
        } else {
          // Create a new document
          const createRes = await fetch("/api/documents", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ title: "", content: "" }),
          });
          if (!createRes.ok) throw new Error("Failed to create document");
          const createData = await createRes.json();
          setDocumentId(createData.document.id);
        }
      } catch (error) {
        console.error("Failed to initialize document:", error);
        showToast({ type: "error", message: "Failed to load document" });
      }
    })();
  }, [setDocumentId, setTitle]);

  // Auto-save with debounce
  const save = useCallback(async () => {
    if (!documentId || !isDirty) return;

    try {
      // Extract title from content (first H1 or first line)
      const titleMatch = content.match(/<h1[^>]*>(.*?)<\/h1>/);
      const title = titleMatch
        ? titleMatch[1].replace(/<[^>]*>/g, "")
        : "";

      await fetch(`/api/documents/${documentId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content, title, wordCount }),
      });
      markSaved();
      setTitle(title);

      // Auto-snapshot every 10 saves
      saveCountRef.current += 1;
      if (saveCountRef.current % 10 === 0) {
        fetch(`/api/documents/${documentId}/snapshot`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ type: "auto" }),
        }).catch(() => {});
      }
    } catch (error) {
      console.error("Auto-save failed:", error);
      showToast({ type: "error", message: "Auto-save failed. Your changes may not be saved.", duration: 8000 });
    }
  }, [documentId, content, wordCount, isDirty, markSaved, setTitle]);

  useEffect(() => {
    if (!isDirty || !documentId) return;

    if (timerRef.current) {
      clearTimeout(timerRef.current);
    }

    timerRef.current = setTimeout(save, 2000);

    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }
    };
  }, [isDirty, content, documentId, save]);

  // Warn user before closing with unsaved changes
  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (useEditorStore.getState().isDirty) {
        e.preventDefault();
      }
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, []);

  return { save, documentId };
}
