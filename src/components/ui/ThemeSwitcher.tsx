import { Monitor, Moon, Sun } from 'lucide-react';
import type { ThemePreference } from '../../lib/theme';

interface ThemeSwitcherProps {
  preference: ThemePreference;
  onChange: (next: ThemePreference) => void;
  variant?: 'segmented' | 'compact';
  iconOnly?: boolean;
  fullWidth?: boolean;
  showTitle?: boolean;
  className?: string;
}

const OPTIONS: Array<{ id: ThemePreference; label: string; icon: typeof Sun }> = [
  { id: 'light', label: 'Light', icon: Sun },
  { id: 'dark', label: 'Dark', icon: Moon },
  { id: 'system', label: 'System', icon: Monitor },
];

export function ThemeSwitcher({
  preference,
  onChange,
  variant = 'segmented',
  iconOnly = false,
  fullWidth = false,
  showTitle = true,
  className = '',
}: ThemeSwitcherProps) {
  if (variant === 'compact') {
    const nextMap: Record<ThemePreference, ThemePreference> = {
      light: 'dark',
      dark: 'system',
      system: 'light',
    };
    const nextPref = nextMap[preference];
    const CurrentIcon = preference === 'dark' ? Moon : preference === 'system' ? Monitor : Sun;

    return (
      <button
        type="button"
        onClick={() => onChange(nextPref)}
        aria-label={`Theme: ${preference}. Switch to ${nextPref} mode`}
        title={showTitle ? `Theme: ${preference[0].toUpperCase()}${preference.slice(1)} (click to switch)` : undefined}
        className={`${
          iconOnly ? 'w-9 h-9 justify-center' : 'min-h-[36px] px-2.5 py-1.5 gap-1.5'
        } inline-flex items-center rounded-lg border border-stone-200/90 dark:border-[#3d291d] bg-white/95 dark:bg-[#1a120d] text-xs font-medium text-stone-700 dark:text-stone-300 hover:bg-orange-50/70 dark:hover:bg-orange-500/15 hover:border-orange-300 hover:text-orange-900 dark:hover:border-orange-400/50 dark:hover:text-orange-100 transition-colors shrink-0 ${className}`}
      >
        <CurrentIcon className="w-3.5 h-3.5 text-orange-600 dark:text-orange-400" aria-hidden="true" />
        {!iconOnly && <span className="hidden xl:inline capitalize">{preference}</span>}
      </button>
    );
  }

  return (
    <div
      role="radiogroup"
      aria-label="Theme preference"
      className={`${
        fullWidth ? 'grid grid-cols-3 w-full' : 'inline-flex items-center'
      } p-1 rounded-lg bg-stone-100/85 dark:bg-[#140d09] border border-stone-200/85 dark:border-[#35241a] gap-0.5 ${className}`}
    >
      {OPTIONS.map((opt) => {
        const Icon = opt.icon;
        const active = preference === opt.id;
        return (
          <button
            key={opt.id}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(opt.id)}
            className={`min-h-[28px] inline-flex items-center justify-center gap-1 px-1.5 sm:px-2 py-1 rounded-md text-[11px] sm:text-xs font-medium transition-all whitespace-nowrap ${
              active
                ? 'bg-gradient-to-r from-orange-700 via-orange-600 to-amber-600 text-white shadow-nav-glow'
                : 'text-stone-600 dark:text-stone-400 hover:text-orange-700 dark:hover:text-orange-200'
            }`}
          >
            <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>{opt.label}</span>
          </button>
        );
      })}
    </div>
  );
}
