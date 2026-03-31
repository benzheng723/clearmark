import { useEffect, useRef, useCallback } from "react";
import type { Editor } from "@tiptap/core";
import type { Node as PmNode } from "@tiptap/pm/model";
import { useAIStore } from "@/stores/ai-store";
import { useEditorStore } from "@/stores/editor-store";
import { ghostTextPluginKey } from "@/extensions/ghost-text";
import {
  setCopilotIssues,
  clearAllCopilotIssues,
  getCopilotState,
} from "@/extensions/inline-copilot";
import type { CopilotApiIssue, CopilotIssue } from "@/types/copilot";

let issueCounter = 0;

function nextIssueId(): string {
  return `copilot-${++issueCounter}-${Date.now()}`;
}

/**
 * Map a character offset within a paragraph's plain text to
 * an absolute ProseMirror document position.
 */
function charOffsetToPmPos(
  paragraphNode: PmNode,
  paragraphContentStart: number,
  charOffset: number
): number {
  let accumulatedChars = 0;
  let result = paragraphContentStart + charOffset; // fallback: simple offset

  paragraphNode.forEach((child, pmOffset) => {
    if (accumulatedChars + child.textContent.length >= charOffset && accumulatedChars <= charOffset) {
      result = paragraphContentStart + pmOffset + (charOffset - accumulatedChars);
    }
    accumulatedChars += child.textContent.length;
  });

  return result;
}

/**
 * Resolve the paragraph node at the cursor position.
 */
function getCursorParagraph(editor: Editor): {
  node: PmNode;
  text: string;
  contentStart: number;
  nodePos: number;
} | null {
  const { $anchor } = editor.state.selection;

  // Walk up to find the paragraph
  for (let depth = $anchor.depth; depth >= 1; depth--) {
    const node = $anchor.node(depth);
    if (node.type.name === "paragraph") {
      return {
        node,
        text: node.textContent,
        contentStart: $anchor.start(depth),
        nodePos: $anchor.before(depth),
      };
    }
  }
  return null;
}

// Minimum rate limit between analyses (ms)
const ANALYSIS_RATE_LIMIT = 3000;
// Idle timeout before auto-analysis (ms)
const IDLE_TIMEOUT = 5000;

export function useInlineCopilot(editor: Editor | null) {
  const {
    copilotEnabled,
    setCopilotAnalyzing,
    setCopilotIssueCount,
  } = useAIStore();

  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const idleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const lastAnalysisRef = useRef<number>(0);
  const prevChildCountRef = useRef<number>(0);
  // Track which paragraph positions have already been analyzed
  const analyzedParagraphsRef = useRef<Set<string>>(new Set());
  // Track if a full scan is in progress
  const fullScanAbortRef = useRef<AbortController | null>(null);

  const cancelAnalysis = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (idleTimerRef.current) {
      clearTimeout(idleTimerRef.current);
      idleTimerRef.current = null;
    }
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
    setCopilotAnalyzing(false);
  }, [setCopilotAnalyzing]);

  const analyzeParagraph = useCallback(
    async (
      paragraphText: string,
      paragraphNode: PmNode,
      paragraphContentStart: number,
      paragraphNodePos: number,
      signal?: AbortSignal
    ) => {
      if (!editor || !copilotEnabled) return;

      // Skip short paragraphs
      if (paragraphText.trim().length < 20) return;

      // Rate limit: 3s between analyses (skip for full scan which manages its own timing)
      if (!signal) {
        const now = Date.now();
        if (now - lastAnalysisRef.current < ANALYSIS_RATE_LIMIT) return;
        lastAnalysisRef.current = now;
      }

      // Don't analyze while ghost text is visible
      const ghostState = ghostTextPluginKey.getState(editor.view.state);
      if (ghostState) return;

      if (!signal) {
        lastAnalysisRef.current = Date.now();
      }
      setCopilotAnalyzing(true);

      const controller = signal ? null : new AbortController();
      if (controller) abortRef.current = controller;
      const effectiveSignal = signal || controller!.signal;

      try {
        // Gather context: paragraphs before and after
        const doc = editor.state.doc;
        let contextBefore = "";
        let contextAfter = "";
        let foundTarget = false;

        doc.forEach((node, offset) => {
          if (offset === paragraphNodePos) {
            foundTarget = true;
            return;
          }
          if (!foundTarget) {
            if (node.textContent.trim()) {
              const lines = contextBefore
                ? contextBefore.split("\n")
                : [];
              if (lines.length >= 2) {
                contextBefore = lines.slice(-1).join("\n") + "\n" + node.textContent;
              } else {
                contextBefore += (contextBefore ? "\n" : "") + node.textContent;
              }
            }
          } else if (!contextAfter && node.textContent.trim()) {
            contextAfter = node.textContent;
          }
        });

        const res = await fetch("/api/ai/copilot", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            paragraphText,
            contextBefore: contextBefore.slice(-1000),
            contextAfter: contextAfter.slice(0, 500),
          }),
          signal: effectiveSignal,
        });

        if (!res.ok) {
          setCopilotAnalyzing(false);
          return;
        }

        const data = await res.json();
        const apiIssues: CopilotApiIssue[] = Array.isArray(data.issues)
          ? data.issues
          : [];

        // Mark this paragraph as analyzed (use text hash as key)
        analyzedParagraphsRef.current.add(`${paragraphNodePos}:${paragraphText.length}`);

        if (apiIssues.length === 0) {
          setCopilotAnalyzing(false);
          const state = getCopilotState(editor);
          setCopilotIssueCount(state?.issues.length || 0);
          return;
        }

        // Map character offsets to ProseMirror positions
        const mappedIssues: CopilotIssue[] = [];

        for (const apiIssue of apiIssues) {
          const pmFrom = charOffsetToPmPos(
            paragraphNode,
            paragraphContentStart,
            apiIssue.range.from
          );
          const pmTo = charOffsetToPmPos(
            paragraphNode,
            paragraphContentStart,
            apiIssue.range.to
          );

          // Verify the mapped text matches
          try {
            const docText = editor.state.doc.textBetween(pmFrom, pmTo);
            if (docText !== apiIssue.originalText) {
              continue;
            }
          } catch {
            continue;
          }

          mappedIssues.push({
            id: nextIssueId(),
            type: apiIssue.type,
            severity: apiIssue.severity,
            range: { from: pmFrom, to: pmTo },
            originalText: apiIssue.originalText,
            suggestion: apiIssue.suggestion,
            explanation: apiIssue.explanation,
          });
        }

        if (mappedIssues.length > 0 && editor) {
          setCopilotIssues(editor, paragraphNodePos, mappedIssues);
        }

        const finalState = getCopilotState(editor);
        setCopilotIssueCount(finalState?.issues.length || 0);
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") {
          // Expected cancellation
        } else {
          console.error("Copilot analysis error:", error);
        }
      } finally {
        setCopilotAnalyzing(false);
        if (!signal) abortRef.current = null;
      }
    },
    [editor, copilotEnabled, setCopilotAnalyzing, setCopilotIssueCount]
  );

  // --- Full document scan ---
  const scanFullDocument = useCallback(async () => {
    if (!editor || !copilotEnabled) return;

    // Cancel any existing scan
    if (fullScanAbortRef.current) {
      fullScanAbortRef.current.abort();
    }

    const controller = new AbortController();
    fullScanAbortRef.current = controller;

    // Clear existing issues first
    clearAllCopilotIssues(editor);
    analyzedParagraphsRef.current.clear();

    // Collect all paragraphs
    const paragraphs: Array<{
      node: PmNode;
      text: string;
      contentStart: number;
      nodePos: number;
    }> = [];

    editor.state.doc.forEach((node, offset) => {
      if (node.type.name === "paragraph" && node.textContent.trim().length >= 20) {
        const $pos = editor.state.doc.resolve(offset + 1);
        paragraphs.push({
          node,
          text: node.textContent,
          contentStart: $pos.start($pos.depth),
          nodePos: offset,
        });
      }
    });

    console.log(`[Copilot] Full scan: ${paragraphs.length} paragraphs`);

    // Analyze paragraphs sequentially to avoid overwhelming the API
    for (const para of paragraphs) {
      if (controller.signal.aborted) break;

      await analyzeParagraph(
        para.text,
        para.node,
        para.contentStart,
        para.nodePos,
        controller.signal
      );

      // Small delay between requests
      if (!controller.signal.aborted) {
        await new Promise((resolve) => setTimeout(resolve, 500));
      }
    }

    fullScanAbortRef.current = null;
  }, [editor, copilotEnabled, analyzeParagraph]);

  // Register scanFullDocument in the Zustand store for toolbar access (P2-12)
  useEffect(() => {
    const { setCopilotScanFn } = useAIStore.getState();
    setCopilotScanFn(scanFullDocument);
    return () => {
      setCopilotScanFn(null);
    };
  }, [scanFullDocument]);

  // --- Trigger 1: Paragraph completion (Enter key) ---
  useEffect(() => {
    if (!editor || !copilotEnabled) return;

    prevChildCountRef.current = editor.state.doc.content.childCount;

    const handleUpdate = () => {
      const currentChildCount = editor.state.doc.content.childCount;
      const prevCount = prevChildCountRef.current;
      prevChildCountRef.current = currentChildCount;

      // Reset idle timer on any edit
      if (idleTimerRef.current) {
        clearTimeout(idleTimerRef.current);
        idleTimerRef.current = null;
      }

      // --- Trigger 2: Idle detection (5s pause) ---
      idleTimerRef.current = setTimeout(() => {
        if (!editor || !copilotEnabled) return;

        const para = getCursorParagraph(editor);
        if (!para) return;

        // Skip if already analyzed this paragraph (same pos + length)
        const key = `${para.nodePos}:${para.text.length}`;
        if (analyzedParagraphsRef.current.has(key)) return;

        cancelAnalysis();
        analyzeParagraph(
          para.text,
          para.node,
          para.contentStart,
          para.nodePos
        );
      }, IDLE_TIMEOUT);

      // Detect new paragraph: child count increased (Enter was pressed)
      if (currentChildCount <= prevCount) return;

      // Find the completed paragraph (the one above the cursor)
      const { $anchor } = editor.state.selection;
      const currentBlockStart = $anchor.before($anchor.depth);
      if (currentBlockStart <= 1) return;

      const prevPos = currentBlockStart - 1;
      if (prevPos < 0) return;

      const $prev = editor.state.doc.resolve(prevPos);
      const prevNode = $prev.parent;

      if (prevNode.type.name !== "paragraph") return;

      const paragraphText = prevNode.textContent;
      const paragraphContentStart = $prev.start($prev.depth);
      const paragraphNodePos = $prev.before($prev.depth);

      cancelAnalysis();

      timerRef.current = setTimeout(() => {
        analyzeParagraph(
          paragraphText,
          prevNode,
          paragraphContentStart,
          paragraphNodePos
        );
      }, 500);
    };

    editor.on("update", handleUpdate);

    return () => {
      editor.off("update", handleUpdate);
      cancelAnalysis();
    };
  }, [editor, copilotEnabled, cancelAnalysis, analyzeParagraph]);

  // --- Trigger 3: Paste detection ---
  useEffect(() => {
    if (!editor || !copilotEnabled) return;

    const handlePaste = () => {
      // Delay slightly to let ProseMirror process the paste
      setTimeout(() => {
        if (!editor || !copilotEnabled) return;

        const para = getCursorParagraph(editor);
        if (!para) return;

        cancelAnalysis();
        timerRef.current = setTimeout(() => {
          analyzeParagraph(
            para.text,
            para.node,
            para.contentStart,
            para.nodePos
          );
        }, 1000); // Slightly longer delay for paste
      }, 100);
    };

    editor.view.dom.addEventListener("paste", handlePaste);
    return () => {
      editor.view.dom.removeEventListener("paste", handlePaste);
    };
  }, [editor, copilotEnabled, cancelAnalysis, analyzeParagraph]);

  // Clear all issues on document switch via Zustand store (P2-13: replaces CustomEvent)
  useEffect(() => {
    if (!editor) return;

    const unsubscribe = useEditorStore.subscribe(
      (state, prevState) => {
        if (
          state.contentLoadedVersion > 0 &&
          state.contentLoadedVersion !== prevState.contentLoadedVersion
        ) {
          cancelAnalysis();
          if (fullScanAbortRef.current) {
            fullScanAbortRef.current.abort();
            fullScanAbortRef.current = null;
          }
          clearAllCopilotIssues(editor);
          setCopilotIssueCount(0);
          prevChildCountRef.current = editor.state.doc.content.childCount;
          analyzedParagraphsRef.current.clear();
        }
      }
    );

    return unsubscribe;
  }, [editor, cancelAnalysis, setCopilotIssueCount]);
}
