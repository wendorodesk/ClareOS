import { ChevronRight } from 'lucide-react';
import type { ReactNode } from 'react';

interface PageHeaderProps {
  title: string;
  description?: string;
  eyebrow?: string;
  breadcrumbs?: Array<{ label: string; onClick?: () => void }>;
  actions?: ReactNode;
}

export function PageHeader({
  title,
  description,
  eyebrow,
  breadcrumbs,
  actions,
}: PageHeaderProps) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3 sm:gap-4 pb-0.5 sm:pb-1">
      <div className="min-w-0 flex-1 max-w-3xl space-y-1">
        {breadcrumbs && breadcrumbs.length > 0 && (
          <nav aria-label="Page path" className="flex flex-wrap items-center gap-1.5 text-xs text-stone-500 dark:text-stone-400">
            {breadcrumbs.map((crumb, idx) => (
              <span key={`${crumb.label}-${idx}`} className="inline-flex items-center gap-1.5">
                {idx > 0 && <ChevronRight className="w-3 h-3 text-stone-300 dark:text-stone-600" aria-hidden="true" />}
                {crumb.onClick ? (
                  <button
                    type="button"
                    onClick={crumb.onClick}
                    className="hover:text-orange-700 dark:hover:text-orange-300 transition-colors"
                  >
                    {crumb.label}
                  </button>
                ) : (
                  <span>{crumb.label}</span>
                )}
              </span>
            ))}
          </nav>
        )}
        {eyebrow && (
          <p className="text-[10px] sm:text-[11px] font-semibold uppercase tracking-wider text-orange-700 dark:text-orange-400">
            {eyebrow}
          </p>
        )}
        <h1 className="text-lg sm:text-2xl font-bold tracking-tight text-stone-900 dark:text-white leading-tight">
          {title}
        </h1>
        {description && (
          <p className="text-xs sm:text-sm text-stone-500 dark:text-stone-400 leading-relaxed">
            {description}
          </p>
        )}
      </div>
      {actions && (
        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto sm:justify-end shrink-0">{actions}</div>
      )}
    </div>
  );
}
