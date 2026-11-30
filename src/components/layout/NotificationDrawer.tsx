import { AlertTriangle, CheckCircle2, RefreshCw, X } from 'lucide-react';
import { formatRelativeTime } from '../../lib/api';
import type { WorkspaceNotification } from '../../types/api';
import type { NavTab } from './navigation';

interface NotificationDrawerProps {
  open: boolean;
  organizationName: string;
  notifications: WorkspaceNotification[];
  onClose: () => void;
  onRefresh: () => void;
  onDismiss: (id: string) => void;
  onClearAll: () => void;
  onInspect: (tab: NavTab) => void;
}

export function NotificationDrawer({
  open,
  organizationName,
  notifications,
  onClose,
  onRefresh,
  onDismiss,
  onClearAll,
  onInspect,
}: NotificationDrawerProps) {
  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Workspace notifications"
      className="fixed inset-0 z-50 flex justify-end"
    >
      <div className="fixed inset-0 bg-stone-950/55 backdrop-blur-[2px]" onClick={onClose} />
      <aside className="relative z-10 w-full max-w-md bg-white dark:bg-[#16100c] border-l border-stone-200 dark:border-[#35241a] flex flex-col h-full shadow-popover">
        <div className="px-5 py-4 border-b border-stone-200 dark:border-[#35241a] flex items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-stone-900 dark:text-white">Workspace Notifications</h2>
            <p className="text-xs text-stone-500 dark:text-stone-400">
              {notifications.length} active alert(s) across {organizationName}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onRefresh}
              className="p-1.5 rounded-lg border border-stone-200 dark:border-[#3d291d] text-stone-500 hover:text-stone-900 dark:hover:text-white"
              aria-label="Refresh notifications"
            >
              <RefreshCw className="w-3.5 h-3.5" />
            </button>
            {notifications.length > 0 && (
              <button
                type="button"
                onClick={onClearAll}
                className="px-2.5 py-1 rounded-lg border border-stone-200 dark:border-[#3d291d] text-xs text-stone-600 dark:text-stone-300 hover:bg-orange-50/60 dark:hover:bg-[#261a13]"
              >
                Dismiss All
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close notifications"
              className="p-1.5 rounded-lg hover:bg-stone-100 dark:hover:bg-[#261a13] text-stone-400 hover:text-stone-700 dark:hover:text-stone-200"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-stone-100 dark:divide-[#2a1d15]">
          {notifications.length === 0 ? (
            <div className="p-10 text-center space-y-2 text-xs text-stone-500">
              <CheckCircle2 className="w-7 h-7 text-emerald-500 mx-auto" aria-hidden="true" />
              <div className="font-semibold text-stone-900 dark:text-white">All clear</div>
              <p>No active deployment failures, expiring credentials, or proxy health alerts.</p>
            </div>
          ) : (
            notifications.map((item) => (
              <div key={item.id} className="p-4 space-y-2 hover:bg-stone-50 dark:hover:bg-[#1e1510]/60 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-1.5 font-medium text-stone-900 dark:text-white">
                    <AlertTriangle
                      className={`w-3.5 h-3.5 shrink-0 ${
                        item.severity === 'error' ? 'text-rose-600 dark:text-rose-400' : 'text-amber-600 dark:text-amber-400'
                      }`}
                      aria-hidden="true"
                    />
                    <span>{item.title}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => onDismiss(item.id)}
                    className="text-stone-400 hover:text-stone-600 dark:hover:text-stone-200 shrink-0"
                    aria-label="Dismiss notification"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
                <p className="text-stone-600 dark:text-stone-300 leading-relaxed">{item.message}</p>
                <div className="flex items-center justify-between text-[11px] text-stone-500">
                  <span>
                    {item.category} · {formatRelativeTime(item.timestamp)}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      onInspect(item.targetTab as NavTab);
                      onClose();
                    }}
                    className="text-orange-700 dark:text-orange-400 font-medium hover:underline"
                  >
                    Inspect
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </aside>
    </div>
  );
}
