import { X, CheckCircle2, AlertTriangle, Info } from 'lucide-react';
import { useAjaStore } from '../../context/AjaStoreContext';

export function ToastStack() {
  const { toasts, dismissToast } = useAjaStore();

  if (toasts.length === 0) return null;

  return (
    <div
      className="fixed bottom-5 right-5 z-50 flex w-full max-w-sm flex-col gap-2.5 px-4 sm:px-0"
      aria-live="polite"
    >
      {toasts.map((toast) => {
        const toneBorder =
          toast.tone === 'error'
            ? 'border-[#A63A3A]/60'
            : toast.tone === 'warning'
            ? 'border-[#C9902A]/60'
            : toast.tone === 'info'
            ? 'border-[#C9A45C]/40'
            : 'border-[#1E7E5A]/60';
        const Icon =
          toast.tone === 'error' || toast.tone === 'warning'
            ? AlertTriangle
            : toast.tone === 'info'
            ? Info
            : CheckCircle2;
        const iconColor =
          toast.tone === 'error'
            ? 'text-[#E06C6C]'
            : toast.tone === 'warning'
            ? 'text-[#E5B354]'
            : toast.tone === 'info'
            ? 'text-[#C9A45C]'
            : 'text-[#44B688]';

        return (
          <div
            key={toast.id}
            className={`flex items-start gap-3 rounded-lg border ${toneBorder} bg-[#11151B] px-4 py-3 shadow-2xl`}
          >
            <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${iconColor}`} />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium text-[#F4F1EA]">{toast.title}</p>
              {toast.detail && (
                <p className="mt-0.5 text-xs text-[#A9A69E]">{toast.detail}</p>
              )}
            </div>
            <button
              type="button"
              onClick={() => dismissToast(toast.id)}
              className="rounded p-0.5 text-[#A9A69E] transition-colors hover:text-[#F4F1EA]"
              aria-label="Dismiss notification"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
