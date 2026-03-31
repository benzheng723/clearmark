import { create } from "zustand";

interface AIState {
  isCompleting: boolean;
  ghostText: string;
  ghostPosition: number;
  completionEnabled: boolean;
  isCommandRunning: boolean;
  streamingContent: string;
  copilotEnabled: boolean;
  copilotAnalyzing: boolean;
  copilotIssueCount: number;

  // P2-12: Copilot scan function stored in Zustand instead of window global
  copilotScanFn: (() => void) | null;

  // P2-13: Slash command via store instead of CustomEvent
  pendingSlashCommand: { command: string } | null;

  setCompleting: (v: boolean) => void;
  setGhostText: (text: string, pos: number) => void;
  clearGhost: () => void;
  setCompletionEnabled: (v: boolean) => void;
  toggleCompletion: () => void;
  setCommandRunning: (v: boolean) => void;
  setStreamingContent: (v: string) => void;
  setCopilotEnabled: (v: boolean) => void;
  toggleCopilot: () => void;
  setCopilotAnalyzing: (v: boolean) => void;
  setCopilotIssueCount: (n: number) => void;

  setCopilotScanFn: (fn: (() => void) | null) => void;
  triggerCopilotScan: () => void;

  setPendingSlashCommand: (cmd: { command: string } | null) => void;
}

export const useAIStore = create<AIState>((set, get) => ({
  isCompleting: false,
  ghostText: "",
  ghostPosition: 0,
  completionEnabled: true,
  isCommandRunning: false,
  streamingContent: "",
  copilotEnabled: true,
  copilotAnalyzing: false,
  copilotIssueCount: 0,
  copilotScanFn: null,
  pendingSlashCommand: null,

  setCompleting: (isCompleting) => set({ isCompleting }),
  setGhostText: (ghostText, ghostPosition) =>
    set({ ghostText, ghostPosition }),
  clearGhost: () => set({ ghostText: "", ghostPosition: 0 }),
  setCompletionEnabled: (completionEnabled) => set({ completionEnabled }),
  toggleCompletion: () =>
    set((s) => ({ completionEnabled: !s.completionEnabled })),
  setCommandRunning: (isCommandRunning) => set({ isCommandRunning }),
  setStreamingContent: (streamingContent) => set({ streamingContent }),
  setCopilotEnabled: (copilotEnabled) => set({ copilotEnabled }),
  toggleCopilot: () =>
    set((s) => ({ copilotEnabled: !s.copilotEnabled })),
  setCopilotAnalyzing: (copilotAnalyzing) => set({ copilotAnalyzing }),
  setCopilotIssueCount: (copilotIssueCount) => set({ copilotIssueCount }),

  setCopilotScanFn: (fn) => set({ copilotScanFn: fn }),
  triggerCopilotScan: () => {
    const fn = get().copilotScanFn;
    if (fn) fn();
  },

  setPendingSlashCommand: (pendingSlashCommand) => set({ pendingSlashCommand }),
}));
