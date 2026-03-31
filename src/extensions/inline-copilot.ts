import { Extension } from "@tiptap/core";
import { Plugin, PluginKey, type EditorState, type Transaction } from "@tiptap/pm/state";
import { Decoration, DecorationSet, type EditorView } from "@tiptap/pm/view";
import tippy, { type Instance as TippyInstance } from "tippy.js";
import type { CopilotIssue, CopilotPluginState } from "@/types/copilot";

export const inlineCopilotPluginKey = new PluginKey("inlineCopilot");

type CopilotMeta =
  | { action: "SET_ISSUES"; paragraphPos: number; issues: CopilotIssue[] }
  | { action: "DISMISS_ISSUE"; issueId: string }
  | { action: "APPLY_FIX"; issueId: string }
  | { action: "TOGGLE_ENABLED"; enabled: boolean }
  | { action: "CLEAR_ALL" };

const TYPE_LABELS: Record<string, string> = {
  expression: "Expression",
  structure: "Structure",
  content: "Content",
  logic: "Logic",
};

const TYPE_LABELS_ZH: Record<string, string> = {
  expression: "表达优化",
  structure: "结构建议",
  content: "内容补充",
  logic: "逻辑检查",
};

function getTypeLabel(type: string, text: string): string {
  const hasChinese = /[\u4e00-\u9fff]/.test(text);
  return hasChinese ? (TYPE_LABELS_ZH[type] || type) : (TYPE_LABELS[type] || type);
}

function createTooltipContent(
  issue: CopilotIssue,
  view: EditorView
): HTMLElement {
  const container = document.createElement("div");
  container.className = "copilot-tooltip";

  // Type label
  const typeEl = document.createElement("div");
  typeEl.className = `copilot-tooltip__type copilot-tooltip__type--${issue.type}`;
  typeEl.textContent = getTypeLabel(issue.type, issue.explanation);
  container.appendChild(typeEl);

  // Explanation
  const explanationEl = document.createElement("div");
  explanationEl.className = "copilot-tooltip__explanation";
  explanationEl.textContent = issue.explanation;
  container.appendChild(explanationEl);

  // Suggestion diff
  const suggestionEl = document.createElement("div");
  suggestionEl.className = "copilot-tooltip__suggestion";
  const originalSpan = document.createElement("span");
  originalSpan.className = "copilot-tooltip__original";
  originalSpan.textContent = issue.originalText;
  const arrow = document.createElement("span");
  arrow.className = "copilot-tooltip__arrow";
  arrow.textContent = " → ";
  const replacementSpan = document.createElement("span");
  replacementSpan.className = "copilot-tooltip__replacement";
  replacementSpan.textContent = issue.suggestion;
  suggestionEl.appendChild(originalSpan);
  suggestionEl.appendChild(arrow);
  suggestionEl.appendChild(replacementSpan);
  container.appendChild(suggestionEl);

  // Action buttons
  const actionsEl = document.createElement("div");
  actionsEl.className = "copilot-tooltip__actions";

  const acceptBtn = document.createElement("button");
  acceptBtn.className = "copilot-tooltip__accept";
  acceptBtn.textContent = "Accept";
  acceptBtn.addEventListener("click", (e) => {
    e.preventDefault();
    e.stopPropagation();
    // Replace text and remove issue
    const { tr } = view.state;
    const currentState = inlineCopilotPluginKey.getState(view.state) as CopilotPluginState | undefined;
    const currentIssue = currentState?.issues.find((i) => i.id === issue.id);
    if (currentIssue) {
      tr.insertText(issue.suggestion, currentIssue.range.from, currentIssue.range.to);
      tr.setMeta(inlineCopilotPluginKey, { action: "APPLY_FIX", issueId: issue.id } as CopilotMeta);
      view.dispatch(tr);
    }
  });

  const dismissBtn = document.createElement("button");
  dismissBtn.className = "copilot-tooltip__dismiss";
  dismissBtn.textContent = "Dismiss";
  dismissBtn.addEventListener("click", (e) => {
    e.preventDefault();
    e.stopPropagation();
    const { tr } = view.state;
    tr.setMeta(inlineCopilotPluginKey, { action: "DISMISS_ISSUE", issueId: issue.id } as CopilotMeta);
    view.dispatch(tr);
  });

  actionsEl.appendChild(acceptBtn);
  actionsEl.appendChild(dismissBtn);
  container.appendChild(actionsEl);

  // Keyboard shortcut hint
  const hintEl = document.createElement("div");
  hintEl.style.cssText = "font-size: 10px; color: var(--muted-foreground); margin-top: 4px; opacity: 0.7;";
  hintEl.textContent = "Enter to accept \u00b7 Esc to dismiss";
  container.appendChild(hintEl);

  // Keyboard handling within tooltip
  container.addEventListener("keydown", (e: KeyboardEvent) => {
    if (e.key === "Enter") {
      e.preventDefault();
      acceptBtn.click();
    } else if (e.key === "Escape") {
      e.preventDefault();
      dismissBtn.click();
    }
  });

  return container;
}

export const InlineCopilot = Extension.create({
  name: "inlineCopilot",

  addProseMirrorPlugins() {
    let activeTippy: TippyInstance | null = null;
    let activeIssueId: string | null = null;

    function destroyTippy() {
      if (activeTippy) {
        activeTippy.destroy();
        activeTippy = null;
        activeIssueId = null;
      }
    }

    return [
      new Plugin({
        key: inlineCopilotPluginKey,

        state: {
          init(): CopilotPluginState {
            return { enabled: true, issues: [] };
          },

          apply(tr: Transaction, value: CopilotPluginState): CopilotPluginState {
            const meta = tr.getMeta(inlineCopilotPluginKey) as CopilotMeta | undefined;

            if (meta) {
              switch (meta.action) {
                case "SET_ISSUES": {
                  // Remove old issues overlapping with the paragraph range, add new ones
                  const newIssueIds = new Set(meta.issues.map((i) => i.id));
                  const surviving = value.issues.filter((i) => !newIssueIds.has(i.id));
                  return {
                    ...value,
                    issues: [...surviving, ...meta.issues],
                  };
                }
                case "DISMISS_ISSUE":
                  return {
                    ...value,
                    issues: value.issues.filter((i) => i.id !== meta.issueId),
                  };
                case "APPLY_FIX":
                  return {
                    ...value,
                    issues: value.issues.filter((i) => i.id !== meta.issueId),
                  };
                case "TOGGLE_ENABLED":
                  return {
                    enabled: meta.enabled,
                    issues: meta.enabled ? value.issues : [],
                  };
                case "CLEAR_ALL":
                  return { ...value, issues: [] };
              }
            }

            // Remap positions on document changes
            if (tr.docChanged && value.issues.length > 0) {
              const mapped: CopilotIssue[] = [];
              for (const issue of value.issues) {
                const newFrom = tr.mapping.map(issue.range.from, 1);
                const newTo = tr.mapping.map(issue.range.to, -1);
                if (newFrom < newTo) {
                  mapped.push({
                    ...issue,
                    range: { from: newFrom, to: newTo },
                  });
                }
                // If from >= to, the issue's range was deleted — discard it
              }
              return { ...value, issues: mapped };
            }

            return value;
          },
        },

        props: {
          decorations(state: EditorState): DecorationSet {
            const pluginState = inlineCopilotPluginKey.getState(state) as CopilotPluginState | undefined;
            if (!pluginState?.enabled || pluginState.issues.length === 0) {
              return DecorationSet.empty;
            }

            const decorations: Decoration[] = [];
            for (const issue of pluginState.issues) {
              if (issue.range.from >= 0 && issue.range.to <= state.doc.content.size && issue.range.from < issue.range.to) {
                decorations.push(
                  Decoration.inline(issue.range.from, issue.range.to, {
                    class: `copilot-issue copilot-issue--${issue.type}`,
                    "data-copilot-id": issue.id,
                  })
                );
              }
            }

            return DecorationSet.create(state.doc, decorations);
          },

          handleKeyDown(view: EditorView, event: KeyboardEvent) {
            // Cmd+. (or Ctrl+.) to open tooltip for nearest issue
            if (event.key === "." && (event.metaKey || event.ctrlKey)) {
              const pluginState = inlineCopilotPluginKey.getState(view.state) as CopilotPluginState | undefined;
              if (!pluginState?.enabled || pluginState.issues.length === 0) return false;

              const { from } = view.state.selection;
              // Find the closest issue to cursor
              let closest: CopilotIssue | null = null;
              let closestDist = Infinity;
              for (const issue of pluginState.issues) {
                const dist = Math.min(
                  Math.abs(issue.range.from - from),
                  Math.abs(issue.range.to - from)
                );
                if (dist < closestDist) {
                  closestDist = dist;
                  closest = issue;
                }
              }

              if (!closest || closestDist > 200) return false;

              // Find the DOM element for this issue
              const issueEl = view.dom.querySelector(`[data-copilot-id="${closest.id}"]`) as HTMLElement | null;
              if (!issueEl) return false;

              destroyTippy();
              activeIssueId = closest.id;
              const content = createTooltipContent(closest, view);
              content.addEventListener("copilot-close", () => { destroyTippy(); });

              activeTippy = tippy(issueEl, {
                content,
                interactive: true,
                trigger: "manual",
                placement: "bottom-start",
                offset: [0, 4],
                appendTo: () => document.body,
                onHide() {
                  activeIssueId = null;
                },
                interactiveBorder: 10,
              });
              activeTippy.show();

              event.preventDefault();
              return true;
            }

            // Escape closes active tooltip
            if (event.key === "Escape" && activeTippy) {
              destroyTippy();
              event.preventDefault();
              return true;
            }

            return false;
          },

          handleDOMEvents: {
            mouseover(view: EditorView, event: MouseEvent) {
              const target = event.target as HTMLElement;
              const issueEl = target.closest("[data-copilot-id]") as HTMLElement | null;

              if (!issueEl) {
                return false;
              }

              const issueId = issueEl.getAttribute("data-copilot-id");
              if (!issueId || issueId === activeIssueId) {
                return false;
              }

              destroyTippy();

              const pluginState = inlineCopilotPluginKey.getState(view.state) as CopilotPluginState | undefined;
              const issue = pluginState?.issues.find((i) => i.id === issueId);
              if (!issue) return false;

              activeIssueId = issueId;
              const content = createTooltipContent(issue, view);

              activeTippy = tippy(issueEl, {
                content,
                interactive: true,
                trigger: "manual",
                placement: "bottom-start",
                offset: [0, 4],
                appendTo: () => document.body,
                onHide() {
                  activeIssueId = null;
                },
                interactiveBorder: 10,
              });
              activeTippy.show();

              // Auto-hide when mouse leaves both element and tooltip
              const handleMouseLeave = () => {
                setTimeout(() => {
                  if (activeTippy && !issueEl.matches(":hover") && !content.matches(":hover")) {
                    destroyTippy();
                  }
                }, 200);
              };
              issueEl.addEventListener("mouseleave", handleMouseLeave, { once: true });

              return false;
            },
          },
        },

        view() {
          return {
            destroy() {
              destroyTippy();
            },
          };
        },
      }),
    ];
  },
});

// --- Helper functions ---

interface EditorLike {
  view: {
    state: EditorState;
    dispatch: (tr: Transaction) => void;
  };
}

export function setCopilotIssues(
  editor: EditorLike,
  paragraphPos: number,
  issues: CopilotIssue[]
): void {
  const { tr } = editor.view.state;
  tr.setMeta(inlineCopilotPluginKey, {
    action: "SET_ISSUES",
    paragraphPos,
    issues,
  } as CopilotMeta);
  editor.view.dispatch(tr);
}

export function dismissCopilotIssue(editor: EditorLike, issueId: string): void {
  const { tr } = editor.view.state;
  tr.setMeta(inlineCopilotPluginKey, {
    action: "DISMISS_ISSUE",
    issueId,
  } as CopilotMeta);
  editor.view.dispatch(tr);
}

export function toggleCopilotPlugin(editor: EditorLike, enabled: boolean): void {
  const { tr } = editor.view.state;
  tr.setMeta(inlineCopilotPluginKey, {
    action: "TOGGLE_ENABLED",
    enabled,
  } as CopilotMeta);
  editor.view.dispatch(tr);
}

export function clearAllCopilotIssues(editor: EditorLike): void {
  const { tr } = editor.view.state;
  tr.setMeta(inlineCopilotPluginKey, { action: "CLEAR_ALL" } as CopilotMeta);
  editor.view.dispatch(tr);
}

export function getCopilotState(editor: EditorLike): CopilotPluginState | null {
  return (inlineCopilotPluginKey.getState(editor.view.state) as CopilotPluginState) || null;
}
