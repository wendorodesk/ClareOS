import type { LucideIcon } from 'lucide-react';

export interface TabOption<T extends string> {
  id: T;
  label: string;
  icon?: LucideIcon;
  badge?: string | number;
}

interface TabsProps<T extends string> {
  tabs: Array<TabOption<T>>;
  activeTab: T;
  onChange: (tab: T) => void;
  ariaLabel?: string;
  variant?: 'underline' | 'segmented';
}

export function Tabs<T extends string>({
  tabs,
  activeTab,
  onChange,
  ariaLabel = 'View tabs',
  variant = 'underline',
}: TabsProps<T>) {
  if (variant === 'segmented') {
    return (
      <div
        role="tablist"
        aria-label={ariaLabel}
        className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl bg-stone-100/85 dark:bg-[#140d09] border border-stone-200/85 dark:border-[#35241a] max-w-full overflow-x-auto"
      >
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const selected = tab.id === activeTab;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => onChange(tab.id)}
              className={`min-h-[32px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all whitespace-nowrap shrink-0 ${
                selected
                  ? 'bg-gradient-to-r from-orange-700 via-orange-600 to-amber-600 text-white shadow-nav-glow'
                  : 'text-stone-700 dark:text-stone-300 hover:text-orange-700 dark:hover:text-orange-300'
              }`}
            >
              {Icon && (
                <Icon
                  className={`w-3.5 h-3.5 shrink-0 ${selected ? 'text-white' : ''}`}
                  aria-hidden="true"
                />
              )}
              <span>{tab.label}</span>
              {tab.badge !== undefined && (
                <span
                  className={`font-mono tabular-nums text-[11px] ${
                    selected ? 'text-orange-100' : 'text-stone-500 dark:text-stone-400'
                  }`}
                >
                  {tab.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>
    );
  }

  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className="flex items-center gap-1 border-b border-stone-200/85 dark:border-[#35241a] overflow-x-auto"
    >
      {tabs.map((tab) => {
        const Icon = tab.icon;
        const selected = tab.id === activeTab;
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={selected}
            onClick={() => onChange(tab.id)}
            className={`inline-flex items-center gap-2 px-3.5 py-2.5 text-xs font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 rounded-t-lg ${
              selected
                ? 'border-orange-600 dark:border-orange-400 text-orange-700 dark:text-orange-300 bg-orange-50/75 dark:bg-orange-500/12'
                : 'border-transparent text-stone-600 dark:text-stone-400 hover:text-orange-700 dark:hover:text-orange-200 hover:border-orange-300 dark:hover:border-orange-500/40'
            }`}
          >
            {Icon && (
              <Icon
                className={`w-3.5 h-3.5 shrink-0 ${selected ? 'text-orange-600 dark:text-orange-400' : ''}`}
                aria-hidden="true"
              />
            )}
            <span>{tab.label}</span>
            {tab.badge !== undefined && (
              <span
                className={`font-mono tabular-nums text-[11px] ${
                  selected ? 'text-orange-700 dark:text-orange-300' : 'text-stone-400 dark:text-stone-500'
                }`}
              >
                ({tab.badge})
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
