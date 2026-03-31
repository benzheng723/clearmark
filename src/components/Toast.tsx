"use client";
import { useToastStore } from "@/stores/toast-store";

export default function ToastContainer() {
  const { toasts, removeToast } = useToastStore();
  if (toasts.length === 0) return null;

  return (
    <div role="status" aria-live="polite" style={{ position: "fixed", bottom: 16, right: 16, zIndex: 9999, display: "flex", flexDirection: "column", gap: 8 }}>
      {toasts.map((toast) => (
        <div key={toast.id} style={{
          padding: "12px 16px",
          borderRadius: 8,
          background: "var(--panel-bg)",
          color: "var(--foreground)",
          borderLeft: `4px solid ${toast.type === "error" ? "#ef4444" : toast.type === "success" ? "#22c55e" : toast.type === "warning" ? "#f59e0b" : "#3b82f6"}`,
          boxShadow: "0 4px 12px rgba(0,0,0,0.15)",
          display: "flex",
          alignItems: "center",
          gap: 12,
          maxWidth: 400,
          fontSize: 13,
          animation: "fadeIn 0.2s ease-out",
        }}>
          <span style={{ flex: 1 }}>{toast.message}</span>
          {toast.action && (
            <button
              onClick={() => {
                toast.action!.onClick();
                removeToast(toast.id);
              }}
              style={{
                background: "none",
                border: "1px solid var(--accent)",
                color: "var(--accent)",
                cursor: "pointer",
                fontSize: 12,
                fontWeight: 600,
                padding: "3px 10px",
                borderRadius: 4,
                lineHeight: 1.4,
                whiteSpace: "nowrap",
                transition: "background 0.15s",
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.background = "var(--accent-light)";
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.background = "none";
              }}
            >
              {toast.action.label}
            </button>
          )}
          <button
            onClick={() => removeToast(toast.id)}
            style={{ background: "none", border: "none", color: "var(--muted-foreground)", cursor: "pointer", fontSize: 16, padding: 0, lineHeight: 1 }}
            aria-label="Close notification"
          >
            {"\u00d7"}
          </button>
        </div>
      ))}
    </div>
  );
}
