import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

export type CardVariant =
  | 'neutral'
  | 'elevated'
  | 'interactive'
  | 'compact'
  | 'primary'
  | 'blue'
  | 'indigo'
  | 'violet'
  | 'cyan'
  | 'teal'
  | 'emerald'
  | 'amber'
  | 'orange'
  | 'pink'
  | 'rose';

const VARIANT_SURFACE_CLASSES: Record<CardVariant, string> = {
  neutral:
    'bg-white/95 dark:bg-[#16100c]/92 border-stone-200/90 dark:border-[#35241a] shadow-card',
  elevated:
    'bg-white dark:bg-[#1c140e] border-stone-200 dark:border-[#442e20] shadow-card-hover',
  interactive:
    'bg-white/95 dark:bg-[#16100c]/92 border-stone-200/90 dark:border-[#35241a] shadow-card hover:border-orange-300 dark:hover:border-orange-400/50 hover:shadow-card-hover transition-all duration-150',
  compact:
    'bg-stone-50/90 dark:bg-[#120c09]/90 border-stone-200/80 dark:border-[#2e1f16]',
  primary:
    'bg-gradient-to-br from-orange-50/95 via-amber-50/75 to-orange-100/60 dark:from-orange-950/45 dark:via-[#1b120c] dark:to-amber-950/30 border-orange-200/90 dark:border-orange-500/35 shadow-card',
  blue:
    'bg-gradient-to-br from-sky-50/85 to-blue-50/55 dark:from-sky-950/40 dark:via-[#141214] dark:to-blue-950/35 border-sky-200/85 dark:border-sky-800/55 shadow-card',
  indigo:
    'bg-gradient-to-br from-indigo-50/85 to-blue-50/50 dark:from-indigo-950/40 dark:via-[#151118] dark:to-indigo-950/30 border-indigo-200/85 dark:border-indigo-800/55 shadow-card',
  violet:
    'bg-gradient-to-br from-violet-50/85 to-purple-50/50 dark:from-violet-950/40 dark:via-[#171117] dark:to-purple-950/30 border-violet-200/85 dark:border-violet-800/55 shadow-card',
  cyan:
    'bg-gradient-to-br from-cyan-50/85 to-sky-50/50 dark:from-cyan-950/40 dark:via-[#121516] dark:to-sky-950/30 border-cyan-200/85 dark:border-cyan-800/55 shadow-card',
  teal:
    'bg-gradient-to-br from-teal-50/85 to-emerald-50/45 dark:from-teal-950/40 dark:via-[#111512] dark:to-emerald-950/30 border-teal-200/85 dark:border-teal-800/55 shadow-card',
  emerald:
    'bg-gradient-to-br from-emerald-50/85 to-teal-50/45 dark:from-emerald-950/40 dark:via-[#111612] dark:to-teal-950/30 border-emerald-200/85 dark:border-emerald-800/55 shadow-card',
  amber:
    'bg-gradient-to-br from-amber-50/85 to-orange-50/45 dark:from-amber-950/40 dark:via-[#1a130c] dark:to-orange-950/30 border-amber-200/85 dark:border-amber-800/60 shadow-card',
  orange:
    'bg-gradient-to-br from-orange-50/90 to-amber-50/55 dark:from-orange-950/45 dark:via-[#1b120c] dark:to-amber-950/30 border-orange-200/90 dark:border-orange-700/60 shadow-card',
  pink:
    'bg-gradient-to-br from-pink-50/85 to-rose-50/45 dark:from-pink-950/40 dark:via-[#191015] dark:to-rose-950/25 border-pink-200/85 dark:border-pink-800/55 shadow-card',
  rose:
    'bg-gradient-to-br from-rose-50/85 to-pink-50/45 dark:from-rose-950/40 dark:via-[#191014] dark:to-pink-950/25 border-rose-200/85 dark:border-rose-800/55 shadow-card',
};

export const ICON_BADGE_CLASSES: Record<CardVariant, string> = {
  neutral: 'bg-stone-100 dark:bg-stone-800/90 text-stone-600 dark:text-stone-300 ring-1 ring-stone-200/70 dark:ring-stone-700/70',
  elevated: 'bg-orange-100/90 dark:bg-orange-500/20 text-orange-700 dark:text-orange-300 ring-1 ring-orange-200/80 dark:ring-orange-500/35',
  interactive: 'bg-orange-100/85 dark:bg-orange-500/20 text-orange-700 dark:text-orange-300 ring-1 ring-orange-200/80 dark:ring-orange-500/35',
  compact: 'bg-white dark:bg-[#1e1510] text-stone-600 dark:text-stone-300 ring-1 ring-stone-200/80 dark:ring-[#3d291d]',
  primary: 'bg-orange-100 dark:bg-orange-500/20 text-orange-700 dark:text-orange-300 ring-1 ring-orange-200/85 dark:ring-orange-500/40',
  blue: 'bg-sky-100/95 dark:bg-sky-900/60 text-sky-700 dark:text-sky-300 ring-1 ring-sky-200/80 dark:ring-sky-700/60',
  indigo: 'bg-indigo-100/95 dark:bg-indigo-900/60 text-indigo-700 dark:text-indigo-300 ring-1 ring-indigo-200/80 dark:ring-indigo-700/60',
  violet: 'bg-violet-100/95 dark:bg-violet-900/60 text-violet-700 dark:text-violet-300 ring-1 ring-violet-200/80 dark:ring-violet-700/60',
  cyan: 'bg-cyan-100/95 dark:bg-cyan-900/60 text-cyan-700 dark:text-cyan-300 ring-1 ring-cyan-200/80 dark:ring-cyan-700/60',
  teal: 'bg-teal-100/95 dark:bg-teal-900/60 text-teal-700 dark:text-teal-300 ring-1 ring-teal-200/80 dark:ring-teal-700/60',
  emerald: 'bg-emerald-100/95 dark:bg-emerald-900/60 text-emerald-700 dark:text-emerald-300 ring-1 ring-emerald-200/80 dark:ring-emerald-700/60',
  amber: 'bg-amber-100/95 dark:bg-amber-900/60 text-amber-700 dark:text-amber-300 ring-1 ring-amber-200/80 dark:ring-amber-700/60',
  orange: 'bg-orange-100/95 dark:bg-orange-900/60 text-orange-700 dark:text-orange-300 ring-1 ring-orange-200/80 dark:ring-orange-700/60',
  pink: 'bg-pink-100/95 dark:bg-pink-900/60 text-pink-700 dark:text-pink-300 ring-1 ring-pink-200/80 dark:ring-pink-700/60',
  rose: 'bg-rose-100/95 dark:bg-rose-900/60 text-rose-700 dark:text-rose-300 ring-1 ring-rose-200/80 dark:ring-rose-700/60',
};

const VALUE_COLOR_CLASSES: Record<CardVariant, string> = {
  neutral: 'text-stone-900 dark:text-white',
  elevated: 'text-stone-900 dark:text-white',
  interactive: 'text-stone-900 dark:text-white',
  compact: 'text-stone-900 dark:text-white',
  primary: 'text-orange-950 dark:text-orange-100',
  blue: 'text-sky-950 dark:text-sky-100',
  indigo: 'text-indigo-950 dark:text-indigo-100',
  violet: 'text-violet-950 dark:text-violet-100',
  cyan: 'text-cyan-950 dark:text-cyan-100',
  teal: 'text-teal-950 dark:text-teal-100',
  emerald: 'text-emerald-800 dark:text-emerald-200',
  amber: 'text-amber-800 dark:text-amber-200',
  orange: 'text-orange-900 dark:text-orange-200',
  pink: 'text-pink-900 dark:text-pink-200',
  rose: 'text-rose-800 dark:text-rose-200',
};

interface CardProps {
  variant?: CardVariant;
  padding?: 'none' | 'sm' | 'md' | 'lg';
  className?: string;
  children: ReactNode;
  onClick?: () => void;
}

const PADDING_MAP = {
  none: '',
  sm: 'p-3 sm:p-3.5',
  md: 'p-4 sm:p-5',
  lg: 'p-4 sm:p-6',
};

export function Card({
  variant = 'neutral',
  padding = 'md',
  className = '',
  children,
  onClick,
}: CardProps) {
  const interactiveHover = onClick
    ? 'cursor-pointer hover:shadow-card-hover hover:border-orange-300 dark:hover:border-orange-400/55 transition-all duration-150 text-left'
    : '';
  const baseClass = `rounded-xl border ${VARIANT_SURFACE_CLASSES[variant]} ${PADDING_MAP[padding]} ${interactiveHover} ${className}`.trim();

  if (onClick) {
    return (
      <button type="button" onClick={onClick} className={`${baseClass} w-full`}>
        {children}
      </button>
    );
  }

  return <div className={baseClass}>{children}</div>;
}

interface MetricCardProps {
  label: string;
  value: string | number;
  variant?: CardVariant;
  icon?: LucideIcon;
  hint?: string;
  onClick?: () => void;
  className?: string;
}

export function MetricCard({
  label,
  value,
  variant = 'neutral',
  icon: Icon,
  hint,
  onClick,
  className = '',
}: MetricCardProps) {
  return (
    <Card
      variant={variant}
      padding="sm"
      onClick={onClick}
      className={`flex flex-col justify-between gap-2 min-h-[86px] sm:min-h-[98px] ${className}`}
    >
      <div className="flex items-start justify-between gap-1.5 sm:gap-2">
        <span className="text-[11px] sm:text-xs font-medium text-stone-600 dark:text-stone-300 leading-snug">
          {label}
        </span>
        {Icon && (
          <span
            className={`w-6 h-6 sm:w-7 sm:h-7 rounded-lg flex items-center justify-center shrink-0 ${ICON_BADGE_CLASSES[variant]}`}
            aria-hidden="true"
          >
            <Icon className="w-3.5 h-3.5" />
          </span>
        )}
      </div>
      <div className="space-y-0.5 min-w-0">
        <div className={`text-lg sm:text-2xl font-bold font-mono tabular-nums tracking-tight leading-tight truncate ${VALUE_COLOR_CLASSES[variant]}`}>
          {value}
        </div>
        {hint && (
          <p className="text-[10px] sm:text-[11px] text-stone-500 dark:text-stone-400 truncate pt-0.5 sm:pt-1">
            {hint}
          </p>
        )}
      </div>
    </Card>
  );
}

interface SectionCardProps {
  title: string;
  description?: string;
  icon?: LucideIcon;
  variant?: CardVariant;
  actions?: ReactNode;
  noPadding?: boolean;
  className?: string;
  children: ReactNode;
}

export function SectionCard({
  title,
  description,
  icon: Icon,
  variant = 'neutral',
  actions,
  noPadding = false,
  className = '',
  children,
}: SectionCardProps) {
  return (
    <section
      className={`rounded-xl border overflow-hidden ${VARIANT_SURFACE_CLASSES[variant]} ${className}`}
    >
      <div className="px-4 py-3.5 sm:px-5 sm:py-4 border-b border-stone-200/80 dark:border-[#35241a] flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          {Icon && (
            <span
              className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${ICON_BADGE_CLASSES[variant]}`}
              aria-hidden="true"
            >
              <Icon className="w-4 h-4" />
            </span>
          )}
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-stone-900 dark:text-white leading-snug truncate">
              {title}
            </h2>
            {description && (
              <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5 leading-relaxed">
                {description}
              </p>
            )}
          </div>
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div>}
      </div>
      <div className={noPadding ? '' : 'p-4 sm:p-5'}>{children}</div>
    </section>
  );
}
