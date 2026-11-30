import {
  AlertCircle,
  AlertTriangle,
  Ban,
  CheckCircle2,
  Clock,
  HelpCircle,
  Loader2,
  RefreshCw,
} from 'lucide-react';

interface StatusIndicatorProps {
  status: string;
  compact?: boolean;
}

export function StatusIndicator({ status, compact = false }: StatusIndicatorProps) {
  const normalized = status.trim().toLowerCase();

  let toneClass =
    'bg-stone-100/90 dark:bg-[#241811] text-stone-700 dark:text-stone-300 border-stone-200/90 dark:border-[#3d291d]';
  let Icon = HelpCircle;
  let spin = false;

  if (
    normalized === 'connected' ||
    normalized === 'success' ||
    normalized === 'succeeded' ||
    normalized === 'completed' ||
    normalized === 'active' ||
    normalized === 'healthy' ||
    normalized === 'verified' ||
    normalized === 'enabled'
  ) {
    toneClass =
      'bg-emerald-50/95 dark:bg-emerald-950/55 text-emerald-700 dark:text-emerald-300 border-emerald-200/90 dark:border-emerald-800/70';
    Icon = CheckCircle2;
  } else if (
    normalized === 'failed' ||
    normalized === 'error' ||
    normalized === 'failure' ||
    normalized === 'denied' ||
    normalized === 'unhealthy' ||
    normalized === 'revoked'
  ) {
    toneClass =
      'bg-rose-50/95 dark:bg-rose-950/55 text-rose-700 dark:text-rose-300 border-rose-200/90 dark:border-rose-800/70';
    Icon = AlertCircle;
  } else if (
    normalized === 'running' ||
    normalized === 'validating' ||
    normalized === 'syncing' ||
    normalized === 'deploying proxy' ||
    normalized === 'configuring route' ||
    normalized === 'configuring dns' ||
    normalized === 'verifying' ||
    normalized === 'in progress'
  ) {
    toneClass =
      'bg-orange-50/95 dark:bg-orange-950/55 text-orange-700 dark:text-orange-300 border-orange-200/90 dark:border-orange-800/70';
    Icon = Loader2;
    spin = true;
  } else if (normalized === 'retrying') {
    toneClass =
      'bg-orange-50/95 dark:bg-orange-950/55 text-orange-700 dark:text-orange-300 border-orange-200/90 dark:border-orange-800/70';
    Icon = RefreshCw;
  } else if (
    normalized === 'warning' ||
    normalized === 'partial' ||
    normalized === 'external change' ||
    normalized === 'needs_reauth' ||
    normalized === 'expiring'
  ) {
    toneClass =
      'bg-amber-50/95 dark:bg-amber-950/55 text-amber-800 dark:text-amber-300 border-amber-200/90 dark:border-amber-800/70';
    Icon = AlertTriangle;
  } else if (
    normalized === 'queued' ||
    normalized === 'pending' ||
    normalized === 'expired' ||
    normalized === 'draft' ||
    normalized === 'paused'
  ) {
    toneClass =
      'bg-amber-50/95 dark:bg-amber-950/45 text-amber-700 dark:text-amber-300 border-amber-200/90 dark:border-amber-800/70';
    Icon = Clock;
  } else if (
    normalized === 'cancelled' ||
    normalized === 'disconnected' ||
    normalized === 'disabled' ||
    normalized === 'removed' ||
    normalized === 'deleted' ||
    normalized === 'deleted remotely'
  ) {
    toneClass =
      'bg-stone-100/95 dark:bg-[#211711] text-stone-600 dark:text-stone-400 border-stone-200/90 dark:border-[#3d291d]';
    Icon = Ban;
  } else if (normalized === 'unknown') {
    toneClass =
      'bg-violet-50/95 dark:bg-violet-950/50 text-violet-700 dark:text-violet-300 border-violet-200/90 dark:border-violet-800/70';
    Icon = HelpCircle;
  }

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md border font-medium whitespace-nowrap ${
        compact ? 'px-1.5 py-0.5 text-[11px]' : 'px-2 py-0.5 text-xs'
      } ${toneClass}`}
    >
      <Icon className={`w-3.5 h-3.5 shrink-0 ${spin ? 'animate-spin' : ''}`} aria-hidden="true" />
      <span>{status}</span>
    </span>
  );
}
