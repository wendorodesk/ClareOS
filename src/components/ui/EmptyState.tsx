import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

interface EmptyStateProps {
  icon?: LucideIcon;
  title: string;
  description: string;
  action?: ReactNode;
}

export function EmptyState({ icon: Icon, title, description, action }: EmptyStateProps) {
  return (
    <div className="py-12 px-6 text-center flex flex-col items-center justify-center space-y-3">
      {Icon && (
        <div className="w-11 h-11 rounded-xl border border-stone-200/90 dark:border-[#35241a] bg-stone-50 dark:bg-[#1a120d] text-orange-600 dark:text-orange-400 flex items-center justify-center shadow-xs">
          <Icon className="w-5 h-5" aria-hidden="true" />
        </div>
      )}
      <div className="space-y-1 max-w-md">
        <h3 className="text-sm font-semibold text-stone-900 dark:text-white">{title}</h3>
        <p className="text-xs text-stone-500 dark:text-stone-400 leading-relaxed">{description}</p>
      </div>
      {action && <div className="pt-1.5">{action}</div>}
    </div>
  );
}
