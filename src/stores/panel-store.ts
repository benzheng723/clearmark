import { create } from "zustand";

export type PanelType = "score" | "challenge" | "restructure" | "knowledge" | "history" | "settings" | null;

interface PanelState {
  activePanel: PanelType;
  isFocusMode: boolean;

  togglePanel: (panel: PanelType) => void;
  closePanel: () => void;
  toggleFocusMode: () => void;
}

export const usePanelStore = create<PanelState>((set, get) => ({
  activePanel: null,
  isFocusMode: false,

  togglePanel: (panel) => {
    const current = get().activePanel;
    set({ activePanel: current === panel ? null : panel });
  },
  closePanel: () => set({ activePanel: null }),
  toggleFocusMode: () => set((s) => ({ isFocusMode: !s.isFocusMode })),
}));
