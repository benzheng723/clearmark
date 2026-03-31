import { useEffect, useRef, useCallback } from "react";
import type { Editor } from "@tiptap/core";
import { useAIStore } from "@/stores/ai-store";
import { showToast } from "@/stores/toast-store";
import { setGhostText, clearGhostText } from "@/extensions/ghost-text";

export function useAICompletion(editor: Editor | null) {
  const { completionEnabled, setCompleting, setGhostText: setStoreGhost, clearGhost } =
    useAIStore();
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const lastContentRef = useRef("");

  const cancelCompletion = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
    if (editor) {
      clearGhostText(editor);
    }
    clearGhost();
    setCompleting(false);
  }, [editor, clearGhost, setCompleting]);

  const triggerCompletion = useCallback(async () => {
    if (!editor || !completionEnabled) return;

    const { from } = editor.state.selection;
    const textBefore = editor.state.doc.textBetween(0, from, "\n");

    // Don't trigger on empty content or very short content
    if (textBefore.trim().length < 5) return;

    // Don't re-trigger for same content
    if (textBefore === lastContentRef.current) return;
    lastContentRef.current = textBefore;

    const totalLength = editor.state.doc.content.size;
    const textAfter =
      from < totalLength
        ? editor.state.doc.textBetween(from, totalLength, "\n")
        : "";

    setCompleting(true);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const res = await fetch("/api/ai/complete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contextBefore: textBefore,
          contextAfter: textAfter,
        }),
        signal: controller.signal,
      });

      if (!res.ok || !res.body) {
        setCompleting(false);
        return;
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let accumulated = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        const text = decoder.decode(value, { stream: true });
        const lines = text.split("\n");

        for (const line of lines) {
          if (!line.startsWith("data: ")) continue;
          try {
            const data = JSON.parse(line.slice(6));
            if (data.error) {
              cancelCompletion();
              return;
            }
            if (data.done) break;
            if (data.token) {
              accumulated += data.token;
              // Update ghost text in editor at cursor position
              const currentPos = editor.state.selection.from;
              setGhostText(editor, accumulated, currentPos);
              setStoreGhost(accumulated, currentPos);
            }
          } catch {
            // Skip malformed lines
          }
        }
      }
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") {
        // Expected cancellation
      } else {
        console.error("AI completion error:", error);
        showToast({ type: "warning", message: "AI completion unavailable" });
      }
    } finally {
      setCompleting(false);
      abortRef.current = null;
    }
  }, [editor, completionEnabled, setCompleting, setStoreGhost, cancelCompletion]);

  // Listen for editor updates and trigger completion with debounce
  useEffect(() => {
    if (!editor || !completionEnabled) return;

    const handleUpdate = () => {
      cancelCompletion();

      timerRef.current = setTimeout(() => {
        triggerCompletion();
      }, 800);
    };

    editor.on("update", handleUpdate);

    return () => {
      editor.off("update", handleUpdate);
      cancelCompletion();
    };
  }, [editor, completionEnabled, cancelCompletion, triggerCompletion]);

  return { cancelCompletion, triggerCompletion };
}
