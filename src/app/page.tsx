"use client";

import { useCallback, useState, useRef, useEffect, useSyncExternalStore } from "react";
import Editor from "@/components/editor/Editor";
import SideToolbar from "@/components/toolbar/SideToolbar";
import StatusBar from "@/components/toolbar/StatusBar";
import PanelContainer from "@/components/panels/PanelContainer";
import DocumentSidebar from "@/components/sidebar/DocumentSidebar";
import { usePanelStore } from "@/stores/panel-store";
import { useDocumentStore } from "@/stores/document-store";
import { useEditorStore } from "@/stores/editor-store";
import { exportMarkdown, exportPDF } from "@/lib/export";
import ToastContainer from "@/components/Toast";
import { ErrorBoundary } from "@/components/ErrorBoundary";

function getThemeSnapshot(): boolean {
  if (typeof document === "undefined") return false;
  return document.documentElement.classList.contains("dark");
}

function getServerThemeSnapshot(): boolean {
  return false;
}

let themeListeners: Array<() => void> = [];
function subscribeTheme(cb: () => void) {
  themeListeners.push(cb);
  return () => {
    themeListeners = themeListeners.filter((l) => l !== cb);
  };
}
function notifyTheme() {
  themeListeners.forEach((l) => l());
}

// Initialize theme on load (runs once)
if (typeof window !== "undefined") {
  const stored = localStorage.getItem("clearmark-theme");
  if (stored === "dark" || (!stored && window.matchMedia("(prefers-color-scheme: dark)").matches)) {
    document.documentElement.classList.add("dark");
  }
}

function ThemeToggle() {
  const isDark = useSyncExternalStore(subscribeTheme, getThemeSnapshot, getServerThemeSnapshot);

  const toggle = useCallback(() => {
    const next = !isDark;
    document.documentElement.classList.toggle("dark", next);
    localStorage.setItem("clearmark-theme", next ? "dark" : "light");
    notifyTheme();
  }, [isDark]);

  return (
    <button
      onClick={toggle}
      className="w-8 h-8 flex items-center justify-center rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
      title={isDark ? "Light mode" : "Dark mode"}
    >
      {isDark ? (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="5" />
          <line x1="12" y1="1" x2="12" y2="3" />
          <line x1="12" y1="21" x2="12" y2="23" />
          <line x1="4.22" y1="4.22" x2="5.64" y2="5.64" />
          <line x1="18.36" y1="18.36" x2="19.78" y2="19.78" />
          <line x1="1" y1="12" x2="3" y2="12" />
          <line x1="21" y1="12" x2="23" y2="12" />
          <line x1="4.22" y1="19.78" x2="5.64" y2="18.36" />
          <line x1="18.36" y1="5.64" x2="19.78" y2="4.22" />
        </svg>
      ) : (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
        </svg>
      )}
    </button>
  );
}

function FocusModeHint() {
  const [visible, setVisible] = useState(false);
  const fadeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (e.clientY <= 50) {
        if (fadeTimerRef.current) {
          clearTimeout(fadeTimerRef.current);
          fadeTimerRef.current = null;
        }
        setVisible(true);
      } else {
        if (!fadeTimerRef.current) {
          fadeTimerRef.current = setTimeout(() => {
            setVisible(false);
            fadeTimerRef.current = null;
          }, 2000);
        }
      }
    };

    window.addEventListener("mousemove", handleMouseMove);
    return () => {
      window.removeEventListener("mousemove", handleMouseMove);
      if (fadeTimerRef.current) clearTimeout(fadeTimerRef.current);
    };
  }, []);

  return (
    <div
      style={{
        position: "fixed",
        top: 0,
        left: 0,
        right: 0,
        height: 36,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: "rgba(0, 0, 0, 0.6)",
        backdropFilter: "blur(4px)",
        color: "rgba(255, 255, 255, 0.9)",
        fontSize: 13,
        zIndex: 100,
        pointerEvents: "none",
        opacity: visible ? 1 : 0,
        transition: "opacity 0.3s ease-in-out",
        letterSpacing: "0.01em",
      }}
    >
      {"Press \u2318\u21E7F to exit focus mode"}
    </div>
  );
}

export default function Home() {
  const { isFocusMode, togglePanel, toggleFocusMode } = usePanelStore();

  // #2: Listen for macOS native menu actions dispatched from WKWebView
  useEffect(() => {
    const handleMenuAction = (e: Event) => {
      const action = (e as CustomEvent).detail?.action;
      switch (action) {
        case "new-document":
          useDocumentStore.getState().createNewDocument();
          break;
        case "export-markdown": {
          const { content, title } = useEditorStore.getState();
          exportMarkdown(content, title);
          break;
        }
        case "export-pdf":
          exportPDF();
          break;
        case "toggle-sidebar":
          toggleFocusMode();
          break;
        case "show-help":
          togglePanel("settings");
          break;
      }
    };
    window.addEventListener("menu-action", handleMenuAction);
    return () => window.removeEventListener("menu-action", handleMenuAction);
  }, [togglePanel, toggleFocusMode]);

  return (
    <div className="h-full flex flex-col">
      {/* Focus mode exit hint */}
      {isFocusMode && <FocusModeHint />}

      {/* Header */}
      {!isFocusMode && (
        <header
          className="h-11 flex items-center px-4 border-b shrink-0 app-header"
          style={{
            borderColor: "var(--toolbar-border)",
            background: "var(--toolbar-bg)",
          }}
        >
          <div className="flex items-center gap-2">
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="text-accent"
            >
              <path d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2z" />
              <polyline points="14 2 14 8 20 8" />
              <path d="M8 13h2M8 17h2M12 13l2 4M16 13l-2 4" />
            </svg>
            <span className="text-sm font-semibold tracking-tight">
              ClearMark
            </span>
          </div>

          <div className="flex-1" />

          {/* Settings button */}
          <button
            onClick={() => togglePanel("settings")}
            className="w-8 h-8 flex items-center justify-center rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
            title="Settings"
            data-toolbar
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="3" />
              <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
            </svg>
          </button>

          {/* Theme toggle */}
          <ThemeToggle />
        </header>
      )}

      {/* Main content */}
      <div className="flex-1 flex min-h-0">
        {/* Left sidebar - Document list */}
        {!isFocusMode && <DocumentSidebar />}

        {/* Editor area */}
        <ErrorBoundary>
          <Editor />
        </ErrorBoundary>

        {/* Panel (slides in from right, between editor and toolbar) */}
        <ErrorBoundary>
          <PanelContainer />
        </ErrorBoundary>

        {/* Right toolbar */}
        <SideToolbar />
      </div>

      {/* Status bar */}
      <StatusBar />
      <ToastContainer />
    </div>
  );
}
