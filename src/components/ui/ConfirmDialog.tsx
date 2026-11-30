import { AlertTriangle, Loader2 } from 'lucide-react';
import { ModalDialog } from './ModalDialog';

export interface ConfirmDialogProps {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void | Promise<void>;
  title: string;
  message: string;
  detail?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: 'danger' | 'warning' | 'primary';
  busy?: boolean;
}

export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  message,
  detail,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  variant = 'danger',
  busy = false,
}: ConfirmDialogProps) {
  const confirmButtonClass =
    variant === 'danger'
      ? 'bg-red-600 hover:bg-red-700 text-white'
      : variant === 'warning'
        ? 'bg-amber-600 hover:bg-amber-700 text-white'
        : 'bg-gradient-to-r from-orange-700 via-orange-600 to-amber-600 hover:from-orange-600 hover:via-orange-500 hover:to-amber-500 text-white';

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title={title}
      maxWidthClass="max-w-md"
      preventClose={busy}
      footer={
        <>
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className="min-h-[38px] px-4 py-2 text-xs font-medium rounded-lg border border-stone-200/90 dark:border-[#3d291d] bg-white dark:bg-[#1a120d] text-stone-700 dark:text-stone-200 hover:bg-orange-50/75 dark:hover:bg-orange-500/15 disabled:opacity-50 transition-colors"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={busy}
            className={`min-h-[38px] inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium rounded-lg disabled:opacity-60 transition-colors whitespace-nowrap shadow-xs ${confirmButtonClass}`}
          >
            {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />}
            <span>{busy ? 'Working...' : confirmLabel}</span>
          </button>
        </>
      }
    >
      <div className="flex items-start gap-3">
        <div
          className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
            variant === 'danger'
              ? 'bg-red-50 dark:bg-red-950/50 text-red-600 dark:text-red-400 border border-red-200/70 dark:border-red-900/60'
              : variant === 'warning'
                ? 'bg-amber-50 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400 border border-amber-200/70 dark:border-amber-900/60'
                : 'bg-orange-50 dark:bg-orange-500/15 text-orange-600 dark:text-orange-400 border border-orange-200/80 dark:border-orange-500/35'
          }`}
        >
          <AlertTriangle className="w-4 h-4" aria-hidden="true" />
        </div>
        <div className="space-y-2 min-w-0">
          <p className="text-sm text-stone-700 dark:text-stone-300 leading-relaxed">{message}</p>
          {detail && (
            <div className="px-3 py-2 rounded-lg bg-stone-100 dark:bg-[#100b08] border border-stone-200 dark:border-[#35241a] font-mono text-xs text-stone-800 dark:text-stone-200 break-all">
              {detail}
            </div>
          )}
        </div>
      </div>
    </ModalDialog>
  );
}
