import type { ReactNode } from 'react';
import { AlertCircle, AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';

interface FeedbackBannerProps {
  variant?: 'success' | 'error' | 'warning' | 'info';
  title?: string;
  message: string;
  onDismiss?: () => void;
  action?: ReactNode;
}

export function FeedbackBanner({
  variant = 'info',
  title,
  message,
  onDismiss,
  action,
}: FeedbackBannerProps) {
  const styles =
    variant === 'success'
      ? 'border-emerald-200/90 dark:border-emerald-900/60 bg-emerald-50/85 dark:bg-emerald-950/30 text-emerald-900 dark:text-emerald-200'
      : variant === 'error'
        ? 'border-red-200/90 dark:border-red-900/60 bg-red-50/85 dark:bg-red-950/30 text-red-900 dark:text-red-200'
        : variant === 'warning'
          ? 'border-amber-200/90 dark:border-amber-900/60 bg-amber-50/85 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200'
          : 'border-blue-200/80 dark:border-blue-900/60 bg-blue-50/75 dark:bg-blue-950/30 text-blue-900 dark:text-blue-200';

  const Icon =
    variant === 'success'
      ? CheckCircle2
      : variant === 'error'
        ? AlertCircle
        : variant === 'warning'
          ? AlertTriangle
          : Info;

  return (
    <div
      role={variant === 'error' || variant === 'warning' ? 'alert' : 'status'}
      className={`rounded-xl border px-4 py-3 text-xs flex flex-wrap items-center justify-between gap-3 shadow-card ${styles}`}
    >
      <div className="flex items-start gap-2.5 min-w-0 flex-1">
        <Icon className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
        <div className="min-w-0 space-y-0.5">
          {title && <div className="font-semibold">{title}</div>}
          <p className="leading-relaxed break-words opacity-95">{message}</p>
        </div>
      </div>
      {(action || onDismiss) && (
        <div className="flex items-center gap-2 shrink-0">
          {action}
          {onDismiss && (
            <button
              type="button"
              onClick={onDismiss}
              aria-label="Dismiss message"
              className="p-1 rounded-md hover:bg-black/5 dark:hover:bg-white/10 text-current opacity-75 hover:opacity-100 transition-opacity"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      )}
    </div>
  );
}
