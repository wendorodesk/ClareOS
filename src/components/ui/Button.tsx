import { Loader2 } from 'lucide-react';
import type { ButtonHTMLAttributes, ReactNode } from 'react';

export type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger' | 'warning';
export type ButtonSize = 'xs' | 'sm' | 'md' | 'lg';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  children: ReactNode;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    'bg-gradient-to-r from-orange-700 via-orange-600 to-amber-600 hover:from-orange-600 hover:via-orange-500 hover:to-amber-500 active:from-orange-800 active:to-amber-700 dark:from-orange-600 dark:via-orange-500 dark:to-amber-600 dark:hover:from-orange-500 dark:hover:via-orange-400 dark:hover:to-amber-500 dark:active:from-orange-700 dark:active:to-amber-700 text-white border border-orange-400/40 dark:border-orange-400/35 shadow-xs',
  secondary:
    'bg-orange-100/90 hover:bg-orange-200/85 text-orange-950 border border-orange-200/90 dark:bg-orange-500/20 dark:text-orange-200 dark:hover:bg-orange-500/30 dark:border-orange-400/35 shadow-xs',
  outline:
    'bg-white/95 dark:bg-[#1a120d] border border-stone-200/90 dark:border-[#3d291d] text-stone-800 dark:text-stone-200 hover:bg-orange-50/75 dark:hover:bg-orange-500/15 hover:border-orange-300 hover:text-orange-900 dark:hover:text-orange-100 dark:hover:border-orange-400/55 shadow-xs',
  ghost:
    'bg-transparent border border-transparent text-stone-700 dark:text-stone-300 hover:bg-orange-50/85 dark:hover:bg-orange-500/15 hover:text-orange-800 dark:hover:text-orange-200',
  danger:
    'bg-rose-600 hover:bg-rose-700 active:bg-rose-800 text-white border border-transparent shadow-xs',
  warning:
    'bg-amber-600 hover:bg-amber-700 active:bg-amber-800 text-white border border-transparent shadow-xs',
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  xs: 'min-h-[30px] px-2.5 py-1 text-[11px] rounded-md gap-1.5',
  sm: 'min-h-[36px] px-3 py-1.5 text-xs rounded-lg gap-1.5',
  md: 'min-h-[38px] px-4 py-2 text-xs rounded-lg gap-2',
  lg: 'min-h-[42px] px-5 py-2.5 text-sm rounded-lg gap-2',
};

export function Button({
  variant = 'outline',
  size = 'md',
  loading = false,
  disabled,
  className = '',
  children,
  type = 'button',
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={`inline-flex items-center justify-center font-medium transition-all duration-150 whitespace-nowrap shrink-0 disabled:opacity-50 disabled:cursor-not-allowed ${VARIANT_CLASSES[variant]} ${SIZE_CLASSES[size]} ${className}`.trim()}
      {...rest}
    >
      {loading && <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" aria-hidden="true" />}
      {children}
    </button>
  );
}
