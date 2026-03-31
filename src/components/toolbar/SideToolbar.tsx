"use client";

import { cn } from "@/lib/utils";
import { usePanelStore } from "@/stores/panel-store";
import { useAIStore } from "@/stores/ai-store";
import { useEditorStore } from "@/stores/editor-store";
import { exportMarkdown, exportPDF } from "@/lib/export";
import { useState, useRef, useEffect } from "react";

const tools = [
  {
    id: "restructure" as const,
    icon: (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M3 6h18M3 12h12M3 18h18M17 12l4 4-4 4" />
      </svg>
    ),
    label: "Restructure",
    shortcut: "",
  },
  {
    id: "knowledge" as const,
    icon: (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="12" cy="12" r="10" />
        <path d="M12 16v-4M12 8h.01" />
      </svg>
    ),
    label: "Knowledge",
    shortcut: "",
  },
  {
    id: "score" as const,
    icon: (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M22 12h-4l-3 9L9 3l-3 9H2" />
      </svg>
    ),
    label: "Score",
    shortcut: "",
  },
  {
    id: "history" as const,
    icon: (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="12" cy="12" r="10" />
        <polyline points="12 6 12 12 16 14" />
      </svg>
    ),
    label: "History",
    shortcut: "",
  },
  {
    id: "completion" as const,
    icon: (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
      </svg>
    ),
    label: "AI Complete",
    shortcut: "",
  },
  {
    id: "copilot" as const,
    icon: (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
        <circle cx="12" cy="12" r="3" />
        <path d="M7 20l1-2M17 20l-1-2" />
      </svg>
    ),
    label: "Copilot",
    shortcut: "",
  },
];

function ExportDropdown() {
  const { content, title } = useEditorStore();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handleClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, [open]);

  return (
    <div ref={ref} className="relative group">
      <button
        onClick={() => setOpen(!open)}
        className={cn(
          "w-10 h-10 flex items-center justify-center rounded-lg transition-colors",
          open
            ? "bg-accent/10 text-accent"
            : "text-muted-foreground hover:text-foreground hover:bg-muted"
        )}
        title="Export"
      >
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
          <polyline points="7 10 12 15 17 10" />
          <line x1="12" y1="15" x2="12" y2="3" />
        </svg>
      </button>

      {/* Tooltip */}
      <div className="absolute right-full mr-2 top-1/2 -translate-y-1/2 px-2 py-1 text-xs rounded bg-foreground text-background whitespace-nowrap opacity-0 pointer-events-none group-hover:opacity-100 transition-opacity z-50">
        Export
      </div>

      {open && (
        <div
          className="absolute right-full mr-2 top-0 w-40 rounded-lg border shadow-lg overflow-hidden z-50"
          style={{ background: "var(--panel-bg)", borderColor: "var(--border)" }}
        >
          <button
            onClick={() => {
              exportMarkdown(content, title);
              setOpen(false);
            }}
            className="w-full text-left px-3 py-2 text-xs hover:bg-muted transition-colors flex items-center gap-2"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2z" />
              <polyline points="14 2 14 8 20 8" />
            </svg>
            Markdown (.md)
          </button>
          <button
            onClick={() => {
              exportPDF();
              setOpen(false);
            }}
            className="w-full text-left px-3 py-2 text-xs hover:bg-muted transition-colors flex items-center gap-2"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2z" />
              <polyline points="14 2 14 8 20 8" />
              <path d="M10 12h4M10 16h4M8 20h8" />
            </svg>
            PDF (Print)
          </button>
        </div>
      )}
    </div>
  );
}

export default function SideToolbar() {
  const { activePanel, togglePanel, isFocusMode } = usePanelStore();
  const { completionEnabled, toggleCompletion, copilotEnabled, toggleCopilot, copilotAnalyzing } = useAIStore();

  if (isFocusMode) return null;

  const handleScanAll = () => {
    useAIStore.getState().triggerCopilotScan();
  };

  return (
    <div
      data-toolbar
      className="w-12 flex flex-col items-center gap-1 py-4 border-l"
      style={{ borderColor: "var(--toolbar-border)", background: "var(--toolbar-bg)" }}
    >
      {tools.map((tool) => {
        const isToggle = tool.id === "completion" || tool.id === "copilot";
        const isActive = isToggle
          ? tool.id === "completion"
            ? completionEnabled
            : copilotEnabled
          : activePanel === tool.id;

        return (
          <div key={tool.id} className="relative group">
            <button
              onClick={() => {
                if (tool.id === "completion") {
                  toggleCompletion();
                } else if (tool.id === "copilot") {
                  toggleCopilot();
                } else {
                  togglePanel(tool.id as "restructure" | "knowledge" | "score" | "history");
                }
              }}
              className={cn(
                "w-10 h-10 flex items-center justify-center rounded-lg transition-colors",
                isActive
                  ? "bg-accent/10 text-accent"
                  : "text-muted-foreground hover:text-foreground hover:bg-muted"
              )}
              title={tool.label}
            >
              {tool.icon}
            </button>

            {/* Tooltip */}
            <div className="absolute right-full mr-2 top-1/2 -translate-y-1/2 px-2 py-1 text-xs rounded bg-foreground text-background whitespace-nowrap opacity-0 pointer-events-none group-hover:opacity-100 transition-opacity z-50">
              {tool.label}
            </div>
          </div>
        );
      })}

      <div className="w-6 h-px my-1" style={{ background: "var(--border)" }} />

      {/* Copilot Full Scan button */}
      {copilotEnabled && (
        <div className="relative group">
          <button
            onClick={handleScanAll}
            disabled={copilotAnalyzing}
            className={cn(
              "w-10 h-10 flex items-center justify-center rounded-lg transition-colors",
              copilotAnalyzing
                ? "text-accent animate-pulse cursor-wait"
                : "text-muted-foreground hover:text-foreground hover:bg-muted"
            )}
            title="Scan All Paragraphs"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="11" cy="11" r="8" />
              <path d="M21 21l-4.35-4.35" />
              <path d="M11 8v6M8 11h6" />
            </svg>
          </button>
          <div className="absolute right-full mr-2 top-1/2 -translate-y-1/2 px-2 py-1 text-xs rounded bg-foreground text-background whitespace-nowrap opacity-0 pointer-events-none group-hover:opacity-100 transition-opacity z-50">
            Scan All
          </div>
        </div>
      )}

      {/* Export dropdown */}
      <ExportDropdown />
    </div>
  );
}
