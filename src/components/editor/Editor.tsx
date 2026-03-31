"use client";

import { useEditor, EditorContent as TiptapEditorContent, ReactRenderer } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Placeholder from "@tiptap/extension-placeholder";
import tippy, { type Instance as TippyInstance } from "tippy.js";
import { useEffect, useCallback, useRef, useState } from "react";
import { useEditorStore } from "@/stores/editor-store";
import { usePanelStore } from "@/stores/panel-store";
import { useAutoSave } from "@/hooks/use-auto-save";
import { useAICompletion } from "@/hooks/use-ai-completion";
import { useInlineCopilot } from "@/hooks/use-inline-copilot";
import { GhostText } from "@/extensions/ghost-text";
import { InlineCopilot } from "@/extensions/inline-copilot";
import { SlashCommand } from "@/extensions/slash-command";
import SlashCommandList, { type SlashCommandListRef } from "./SlashCommandList";
import { countWords } from "@/lib/utils";
import { useAIStore } from "@/stores/ai-store";
import { showToast } from "@/stores/toast-store";
import { exportMarkdown } from "@/lib/export";
import type { Editor as TiptapEditor } from "@tiptap/react";

function FloatingToolbar({ editor }: { editor: TiptapEditor }) {
  const toolbarRef = useRef<HTMLDivElement>(null);
  const tippyRef = useRef<TippyInstance | null>(null);
  const [, forceUpdate] = useState(0);

  useEffect(() => {
    if (!toolbarRef.current) return;

    const el = toolbarRef.current;

    const updateToolbar = () => {
      const { from, to } = editor.state.selection;
      const hasSelection = from !== to;

      if (hasSelection && tippyRef.current) {
        tippyRef.current.setProps({
          getReferenceClientRect: () => {
            const { ranges } = editor.state.selection;
            const domRange = editor.view.domAtPos(ranges[0].$from.pos);
            const range = document.createRange();
            range.setStart(domRange.node, domRange.offset);
            const toPos = editor.view.domAtPos(ranges[0].$to.pos);
            range.setEnd(toPos.node, toPos.offset);
            return range.getBoundingClientRect();
          },
        });
        tippyRef.current.show();
        forceUpdate((n) => n + 1);
      } else if (tippyRef.current) {
        tippyRef.current.hide();
      }
    };

    tippyRef.current = tippy(document.body, {
      appendTo: () => document.body,
      content: el,
      interactive: true,
      trigger: "manual",
      placement: "top",
      offset: [0, 8],
      duration: 100,
      getReferenceClientRect: () => new DOMRect(),
    });

    editor.on("selectionUpdate", updateToolbar);
    editor.on("blur", () => tippyRef.current?.hide());

    return () => {
      editor.off("selectionUpdate", updateToolbar);
      tippyRef.current?.destroy();
    };
  }, [editor]);

  const btn = (active: boolean) =>
    active ? "is-active" : "";

  return (
    <div ref={toolbarRef} className="bubble-menu">
      <button className={btn(editor.isActive("bold"))} onClick={() => editor.chain().focus().toggleBold().run()} title="Bold (⌘B)">
        <strong>B</strong>
      </button>
      <button className={btn(editor.isActive("italic"))} onClick={() => editor.chain().focus().toggleItalic().run()} title="Italic (⌘I)">
        <em>I</em>
      </button>
      <button className={btn(editor.isActive("strike"))} onClick={() => editor.chain().focus().toggleStrike().run()} title="Strike">
        <s>S</s>
      </button>
      <button className={btn(editor.isActive("code"))} onClick={() => editor.chain().focus().toggleCode().run()} title="Code">
        {"</>"}
      </button>
      <div className="bubble-sep" />
      <button className={btn(editor.isActive("heading", { level: 2 }))} onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()} title="H2">
        H2
      </button>
      <button className={btn(editor.isActive("heading", { level: 3 }))} onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()} title="H3">
        H3
      </button>
      <div className="bubble-sep" />
      <button className={btn(editor.isActive("bulletList"))} onClick={() => editor.chain().focus().toggleBulletList().run()} title="List">
        &bull;
      </button>
      <button className={btn(editor.isActive("blockquote"))} onClick={() => editor.chain().focus().toggleBlockquote().run()} title="Quote">
        &ldquo;
      </button>
    </div>
  );
}

export default function Editor() {
  const { setContent, setWordCount } = useEditorStore();
  const contentLoadedRef = useRef(false);

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: { levels: [1, 2, 3, 4] },
        codeBlock: { HTMLAttributes: { class: "code-block" } },
      }),
      Placeholder.configure({
        placeholder: "Start writing... Use / for commands",
      }),
      GhostText,
      InlineCopilot,
      SlashCommand.configure({
        suggestion: {
          render: () => {
            let component: ReactRenderer<SlashCommandListRef> | null = null;
            let popup: TippyInstance[] | null = null;

            return {
              // eslint-disable-next-line @typescript-eslint/no-explicit-any
              onStart: (props: any) => {
                component = new ReactRenderer(SlashCommandList, {
                  props,
                  editor: props.editor,
                });

                if (!props.clientRect) return;

                popup = tippy("body", {
                  getReferenceClientRect: props.clientRect,
                  appendTo: () => document.body,
                  content: component.element,
                  showOnCreate: true,
                  interactive: true,
                  trigger: "manual",
                  placement: "bottom-start",
                  offset: [0, 4],
                });
              },
              // eslint-disable-next-line @typescript-eslint/no-explicit-any
              onUpdate: (props: any) => {
                component?.updateProps(props);
                if (popup?.[0] && props.clientRect) {
                  popup[0].setProps({
                    getReferenceClientRect: props.clientRect,
                  });
                }
              },
              // eslint-disable-next-line @typescript-eslint/no-explicit-any
              onKeyDown: (props: any) => {
                if (props.event.key === "Escape") {
                  popup?.[0]?.hide();
                  return true;
                }
                return component?.ref?.onKeyDown(props) || false;
              },
              onExit: () => {
                popup?.[0]?.destroy();
                component?.destroy();
              },
            };
          },
        },
      }),
    ],
    content: "",
    editorProps: {
      attributes: {
        class: "tiptap prose-editor",
        role: "textbox",
        "aria-label": "Markdown editor",
        "aria-multiline": "true",
      },
    },
    onUpdate: ({ editor }) => {
      const text = editor.getText();
      const html = editor.getHTML();
      setContent(html);
      setWordCount(countWords(text));
    },
    immediatelyRender: false,
  });

  // Initialize auto-save
  useAutoSave();

  // Initialize AI completion (ghost text)
  useAICompletion(editor);

  // Initialize inline copilot (paragraph analysis)
  useInlineCopilot(editor);

  // Handle slash command execution via Zustand store (P2-13: replaces CustomEvent)
  useEffect(() => {
    if (!editor) return;

    const unsubscribe = useAIStore.subscribe(
      (state, prevState) => {
        if (state.pendingSlashCommand && state.pendingSlashCommand !== prevState.pendingSlashCommand) {
          const { command } = state.pendingSlashCommand;
          // Clear immediately so it doesn't re-trigger
          useAIStore.getState().setPendingSlashCommand(null);

          const { from, to } = editor.state.selection;
          const selectedText = editor.state.doc.textBetween(from, to, "\n");
          const fullContent = editor.getText();

          useAIStore.getState().setCommandRunning(true);
          useAIStore.getState().setStreamingContent("");

          (async () => {
            try {
              const res = await fetch("/api/ai/command", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  command,
                  selection: selectedText,
                  fullContent,
                }),
              });

              if (!res.ok || !res.body) return;

              const reader = res.body.getReader();
              const decoder = new TextDecoder();
              let result = "";

              while (true) {
                const { done, value } = await reader.read();
                if (done) break;

                const text = decoder.decode(value, { stream: true });
                for (const line of text.split("\n")) {
                  if (!line.startsWith("data: ")) continue;
                  try {
                    const data = JSON.parse(line.slice(6));
                    if (data.done) break;
                    if (data.token) {
                      result += data.token;
                      useAIStore.getState().setStreamingContent(result);
                    }
                  } catch {
                    // skip
                  }
                }
              }

              // Insert result into editor
              if (result && editor) {
                if (selectedText) {
                  editor.chain().focus().deleteRange({ from, to }).insertContent(result).run();
                } else {
                  editor.chain().focus().insertContent(result).run();
                }
              }
            } catch (error) {
              console.error("Slash command error:", error);
              showToast({ type: "error", message: "AI command failed. Please try again." });
            } finally {
              useAIStore.getState().setCommandRunning(false);
              useAIStore.getState().setStreamingContent("");
            }
          })();
        }
      }
    );

    return unsubscribe;
  }, [editor]);

  // Load saved content into editor when it becomes available
  useEffect(() => {
    if (!editor || contentLoadedRef.current) return;

    const unsubscribe = useEditorStore.subscribe((state, prevState) => {
      if (
        !contentLoadedRef.current &&
        state.content &&
        state.content !== prevState.content &&
        !state.isDirty
      ) {
        contentLoadedRef.current = true;
        editor.commands.setContent(state.content, { emitUpdate: false });
      }
    });

    return unsubscribe;
  }, [editor]);

  // Listen for document switch / rollback reload via Zustand store (P2-13: replaces CustomEvent)
  useEffect(() => {
    if (!editor) return;

    const unsubscribe = useEditorStore.subscribe(
      (state, prevState) => {
        if (
          state.contentLoadedVersion > 0 &&
          state.contentLoadedVersion !== prevState.contentLoadedVersion &&
          state.pendingContent !== null
        ) {
          contentLoadedRef.current = true;
          editor.commands.setContent(state.pendingContent, { emitUpdate: false });
        }
      }
    );

    return unsubscribe;
  }, [editor]);

  // Keyboard shortcuts
  const handleKeyDown = useCallback(
    (e: KeyboardEvent) => {
      if (!editor) return;
      const mod = e.metaKey || e.ctrlKey;

      // Cmd+S - Manual save (prevent browser default)
      if (mod && e.key === "s" && !e.shiftKey) {
        e.preventDefault();
        return;
      }

      // Cmd+Shift+F - Toggle focus mode
      if (mod && e.shiftKey && e.key === "F") {
        e.preventDefault();
        usePanelStore.getState().toggleFocusMode();
        return;
      }

      // Cmd+Shift+J - Toggle score panel
      if (mod && e.shiftKey && e.key === "J") {
        e.preventDefault();
        usePanelStore.getState().togglePanel("score");
        return;
      }

      // Cmd+K - Toggle knowledge panel
      if (mod && e.key === "k") {
        e.preventDefault();
        usePanelStore.getState().togglePanel("knowledge");
        return;
      }

      // Cmd+E - Export as Markdown
      if (mod && e.key === "e") {
        e.preventDefault();
        const state = useEditorStore.getState();
        exportMarkdown(state.content, state.title);
        return;
      }
    },
    [editor]
  );

  useEffect(() => {
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [handleKeyDown]);

  if (!editor) {
    return (
      <div className="flex-1 flex items-center justify-center">
        <div className="text-muted-foreground text-sm">Loading editor...</div>
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-y-auto px-4 py-8">
      <div className="max-w-[720px] mx-auto">
        <FloatingToolbar editor={editor} />
        <TiptapEditorContent editor={editor} />
      </div>
    </div>
  );
}
