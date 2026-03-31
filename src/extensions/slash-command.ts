import { Extension, type Editor as TiptapEditor, type Range } from "@tiptap/core";
import Suggestion, { type SuggestionOptions } from "@tiptap/suggestion";
import { PluginKey } from "@tiptap/pm/state";
import { useAIStore } from "@/stores/ai-store";

export const slashCommandPluginKey = new PluginKey("slashCommand");

export interface SlashCommandItem {
  id: string;
  label: string;
  description: string;
  icon: string;
}

export const SLASH_COMMANDS: SlashCommandItem[] = [
  {
    id: "expand",
    label: "Expand",
    description: "Elaborate and add more detail",
    icon: "\u2197\uFE0F",
  },
  {
    id: "simplify",
    label: "Simplify",
    description: "Make text more concise and clear",
    icon: "\u2728",
  },
  {
    id: "restructure",
    label: "Restructure",
    description: "Reorganize paragraph structure",
    icon: "\uD83D\uDD04",
  },
  {
    id: "example",
    label: "Add Example",
    description: "Generate a practical example",
    icon: "\uD83D\uDCCB",
  },
  {
    id: "checklist",
    label: "Checklist",
    description: "Convert text to a checklist",
    icon: "\u2705",
  },
  {
    id: "ai-review",
    label: "AI Review",
    description: "Review from AI's perspective",
    icon: "\uD83D\uDD0D",
  },
];

export const SlashCommand = Extension.create({
  name: "slashCommand",

  addOptions() {
    return {
      suggestion: {
        char: "/",
        pluginKey: slashCommandPluginKey,
        command: ({
          editor,
          range,
          props,
        }: {
          editor: TiptapEditor;
          range: Range;
          props: SlashCommandItem;
        }) => {
          // Delete the slash command text
          editor.chain().focus().deleteRange(range).run();
          // Trigger command via Zustand store (P2-13: replaces CustomEvent)
          useAIStore.getState().setPendingSlashCommand({ command: props.id });
        },
        items: ({ query }: { query: string }) => {
          return SLASH_COMMANDS.filter((item) =>
            item.label.toLowerCase().includes(query.toLowerCase())
          );
        },
      } as Partial<SuggestionOptions>,
    };
  },

  addProseMirrorPlugins() {
    return [
      Suggestion({
        editor: this.editor,
        ...this.options.suggestion,
      }),
    ];
  },
});
