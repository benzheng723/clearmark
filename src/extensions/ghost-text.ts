import { Extension } from "@tiptap/core";
import { Plugin, PluginKey, type EditorState, type Transaction } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";

export const ghostTextPluginKey = new PluginKey("ghostText");

export interface GhostTextState {
  text: string;
  pos: number;
}

interface EditorLike {
  view: {
    state: EditorState;
    dispatch: (tr: Transaction) => void;
  };
}

export const GhostText = Extension.create({
  name: "ghostText",

  addProseMirrorPlugins() {
    return [
      new Plugin({
        key: ghostTextPluginKey,

        state: {
          init(): GhostTextState | null {
            return null;
          },
          apply(tr, value): GhostTextState | null {
            // Check for ghost text metadata in transaction
            const ghostMeta = tr.getMeta(ghostTextPluginKey);
            if (ghostMeta !== undefined) {
              return ghostMeta; // null to clear, or { text, pos } to show
            }
            // Clear ghost text on any document change
            if (tr.docChanged) {
              return null;
            }
            // Remap position if selection changed
            if (value && tr.selectionSet) {
              return null;
            }
            return value;
          },
        },

        props: {
          decorations(state) {
            const ghostState = ghostTextPluginKey.getState(state);
            if (!ghostState || !ghostState.text) {
              return DecorationSet.empty;
            }

            const widget = Decoration.widget(ghostState.pos, () => {
              const span = document.createElement("span");
              span.className = "ghost-text";
              span.textContent = ghostState.text;
              span.setAttribute("data-ghost", "true");
              return span;
            }, { side: 1 });

            return DecorationSet.create(state.doc, [widget]);
          },

          handleKeyDown(view, event) {
            const ghostState = ghostTextPluginKey.getState(view.state);
            if (!ghostState || !ghostState.text) return false;

            // Tab to accept ghost text
            if (event.key === "Tab") {
              event.preventDefault();
              const { tr } = view.state;
              // Insert the ghost text at the current position
              tr.insertText(ghostState.text, ghostState.pos);
              // Clear ghost text
              tr.setMeta(ghostTextPluginKey, null);
              view.dispatch(tr);
              return true;
            }

            // Escape to dismiss
            if (event.key === "Escape") {
              event.preventDefault();
              const { tr } = view.state;
              tr.setMeta(ghostTextPluginKey, null);
              view.dispatch(tr);
              return true;
            }

            return false;
          },
        },
      }),
    ];
  },
});

// Helper functions to control ghost text from outside
export function setGhostText(
  editor: EditorLike,
  text: string,
  pos: number
) {
  const { tr } = editor.view.state;
  tr.setMeta(ghostTextPluginKey, { text, pos });
  editor.view.dispatch(tr);
}

export function clearGhostText(
  editor: EditorLike
) {
  const { tr } = editor.view.state;
  tr.setMeta(ghostTextPluginKey, null);
  editor.view.dispatch(tr);
}

export function getGhostTextState(
  editor: EditorLike
): GhostTextState | null {
  return ghostTextPluginKey.getState(editor.view.state) || null;
}
