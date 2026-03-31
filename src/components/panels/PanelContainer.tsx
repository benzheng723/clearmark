"use client";

import { useEffect, useRef } from "react";
import { usePanelStore } from "@/stores/panel-store";
import ScorePanel from "./ScorePanel";
import KnowledgePanel from "./KnowledgePanel";
import RestructurePanel from "./RestructurePanel";
import SettingsPanel from "./SettingsPanel";
import HistoryPanel from "./HistoryPanel";

const panelComponents: Record<string, React.ComponentType> = {
  score: ScorePanel,
  knowledge: KnowledgePanel,
  restructure: RestructurePanel,
  settings: SettingsPanel,
  history: HistoryPanel,
};

export default function PanelContainer() {
  const { activePanel, closePanel, isFocusMode } = usePanelStore();
  const panelRef = useRef<HTMLDivElement>(null);

  // Close panel on click outside
  useEffect(() => {
    if (!activePanel) return;

    const handleClick = (e: MouseEvent) => {
      if (
        panelRef.current &&
        !panelRef.current.contains(e.target as Node) &&
        !(e.target as HTMLElement).closest("[data-toolbar]")
      ) {
        closePanel();
      }
    };

    // Close on Escape
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") closePanel();
    };

    document.addEventListener("mousedown", handleClick);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClick);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [activePanel, closePanel]);

  if (isFocusMode || !activePanel) return null;

  const PanelComponent = panelComponents[activePanel];
  if (!PanelComponent) return null;

  return (
    <div
      ref={panelRef}
      className="w-[380px] border-l overflow-y-auto shrink-0 animate-slide-in"
      style={{
        borderColor: "var(--toolbar-border)",
        background: "var(--panel-bg)",
        position: "relative",
      }}
    >
      {/* Close button */}
      <button
        onClick={closePanel}
        aria-label="Close panel"
        style={{
          position: "absolute",
          top: 8,
          right: 8,
          zIndex: 10,
          width: 28,
          height: 28,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          borderRadius: 6,
          border: "none",
          background: "transparent",
          color: "var(--muted-foreground)",
          cursor: "pointer",
          transition: "background 0.15s, color 0.15s",
        }}
        onMouseEnter={(e) => {
          e.currentTarget.style.background = "var(--muted)";
          e.currentTarget.style.color = "var(--foreground)";
        }}
        onMouseLeave={(e) => {
          e.currentTarget.style.background = "transparent";
          e.currentTarget.style.color = "var(--muted-foreground)";
        }}
      >
        <svg
          width="14"
          height="14"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <line x1="18" y1="6" x2="6" y2="18" />
          <line x1="6" y1="6" x2="18" y2="18" />
        </svg>
      </button>
      <PanelComponent />
    </div>
  );
}
