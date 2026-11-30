import { useState } from 'react';
import { Cloud } from 'lucide-react';

export const CLAREOS_LOGO_SRC = '/brand/clareos-logo.png';
export const CLAREOS_WORDMARK_SRC =
  '/assets/aistudio/4b9ee5cb-daea-4ebb-90e4-0a2686a8d349-removebg-preview__1__bb9695c6.png';

interface BrandMarkProps {
  size?: 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<BrandMarkProps['size']>, string> = {
  sm: 'w-7 h-7 rounded-lg',
  md: 'w-8 h-8 rounded-lg',
  lg: 'w-10 h-10 rounded-xl',
  xl: 'w-12 h-12 rounded-2xl',
};

const ICON_CLASSES: Record<NonNullable<BrandMarkProps['size']>, string> = {
  sm: 'w-4 h-4',
  md: 'w-4 h-4',
  lg: 'w-5 h-5',
  xl: 'w-6 h-6',
};

export function BrandMark({ size = 'md', className = '' }: BrandMarkProps) {
  const [imgFailed, setImgFailed] = useState(false);

  if (imgFailed) {
    return (
      <div
        className={`${SIZE_CLASSES[size]} bg-gradient-to-br from-orange-600 to-amber-600 text-white flex items-center justify-center shrink-0 shadow-sm ${className}`}
        aria-hidden="true"
      >
        <Cloud className={ICON_CLASSES[size]} />
      </div>
    );
  }

  return (
    <img
      src={CLAREOS_LOGO_SRC}
      alt="ClareOS logo"
      referrerPolicy="no-referrer"
      onError={() => setImgFailed(true)}
      className={`${SIZE_CLASSES[size]} object-cover shrink-0 shadow-sm ring-1 ring-black/5 dark:ring-white/10 ${className}`}
    />
  );
}

interface BrandWordmarkProps {
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const WORDMARK_HEIGHT_CLASSES: Record<NonNullable<BrandWordmarkProps['size']>, string> = {
  sm: 'h-7 sm:h-8',
  md: 'h-9 sm:h-10',
  lg: 'h-10 sm:h-12',
};

export function BrandWordmark({ size = 'md', className = '' }: BrandWordmarkProps) {
  const [imgFailed, setImgFailed] = useState(false);

  if (imgFailed) {
    return (
      <div className={`inline-flex items-center gap-2.5 ${className}`}>
        <BrandMark size={size === 'sm' ? 'sm' : 'md'} />
        <span className="font-bold text-xl tracking-tight text-stone-900 dark:text-white">Clare-OS</span>
      </div>
    );
  }

  return (
    <img
      src={CLAREOS_WORDMARK_SRC}
      alt="Clare-OS"
      referrerPolicy="no-referrer"
      onError={() => setImgFailed(true)}
      className={`${WORDMARK_HEIGHT_CLASSES[size]} w-auto object-contain select-none bg-transparent dark:brightness-125 dark:drop-shadow-[0_1px_10px_rgba(255,255,255,0.18)] ${className}`}
    />
  );
}
