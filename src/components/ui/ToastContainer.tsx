import React from 'react';
import { CheckCircle2, Info, AlertCircle, X, RotateCcw } from 'lucide-react';

export interface ToastItem {
  id: string;
  message: string;
  variant: 'success' | 'info' | 'error';
  onUndo?: () => void;
}

interface ToastContainerProps {
  toasts: ToastItem[];
  onDismiss: (id: string) => void;
}

export const ToastContainer: React.FC<ToastContainerProps> = ({ toasts, onDismiss }) => {
  if (!toasts.length) return null;

  return (
    <div
      aria-live="polite"
      className="fixed bottom-20 md:bottom-5 left-1/2 -translate-x-1/2 md:left-auto md:right-5 md:translate-x-0 z-50 flex flex-col gap-2 w-[calc(100vw-2rem)] max-w-sm pointer-events-none"
    >
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className="pointer-events-auto flex items-center justify-between gap-3 rounded-xl px-4 py-3 bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 shadow-lg border border-zinc-800 dark:border-zinc-200"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            {toast.variant === 'success' && <CheckCircle2 className="w-4 h-4 text-emerald-400 dark:text-emerald-600 shrink-0" />}
            {toast.variant === 'info' && <Info className="w-4 h-4 text-accent-ink dark:text-accent shrink-0" />}
            {toast.variant === 'error' && <AlertCircle className="w-4 h-4 text-red-400 dark:text-red-600 shrink-0" />}
            <span className="text-sm font-semibold truncate">{toast.message}</span>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {toast.onUndo && (
              <button
                type="button"
                onClick={() => {
                  toast.onUndo?.();
                  onDismiss(toast.id);
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[13px] font-semibold bg-white/15 dark:bg-zinc-900/10 hover:bg-white/25 dark:hover:bg-zinc-900/20 transition-colors whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Undo
              </button>
            )}
            <button
              type="button"
              onClick={() => onDismiss(toast.id)}
              aria-label="Dismiss notification"
              className="p-1.5 rounded-xl opacity-70 hover:opacity-100 transition-opacity"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      ))}
    </div>
  );
};
