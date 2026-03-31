import { create } from "zustand";

export interface ToastAction {
  label: string;
  onClick: () => void;
}

export interface Toast {
  id: string;
  type: "success" | "error" | "warning" | "info";
  message: string;
  duration?: number;
  action?: ToastAction;
}

interface ToastState {
  toasts: Toast[];
  addToast: (toast: Omit<Toast, "id">) => string;
  removeToast: (id: string) => void;
}

let toastCounter = 0;

export const useToastStore = create<ToastState>((set) => ({
  toasts: [],
  addToast: (toast) => {
    const id = `toast-${++toastCounter}`;
    set((state) => {
      const updated = [...state.toasts, { ...toast, id }];
      // Keep at most 5 toasts, remove oldest if exceeded
      return { toasts: updated.length > 5 ? updated.slice(-5) : updated };
    });
    // Auto-remove after duration
    const duration = toast.duration ?? (toast.type === "error" ? 5000 : 3000);
    setTimeout(() => {
      set((state) => ({
        toasts: state.toasts.filter((t) => t.id !== id),
      }));
    }, duration);
    return id;
  },
  removeToast: (id) =>
    set((state) => ({
      toasts: state.toasts.filter((t) => t.id !== id),
    })),
}));

// Convenience function for use outside React components
export function showToast(toast: Omit<Toast, "id">): string {
  return useToastStore.getState().addToast(toast);
}
