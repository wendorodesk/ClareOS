import { ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from './Button';

interface SortHeaderProps<T extends string> {
  label: string;
  field: T;
  activeField: T;
  direction: 'asc' | 'desc';
  onSort: (field: T) => void;
  align?: 'left' | 'right';
}

export function SortHeader<T extends string>({
  label,
  field,
  activeField,
  direction,
  onSort,
  align = 'left',
}: SortHeaderProps<T>) {
  const active = activeField === field;
  return (
    <button
      type="button"
      onClick={() => onSort(field)}
      className={`inline-flex items-center gap-1 font-medium transition-colors hover:text-orange-700 dark:hover:text-orange-200 ${
        align === 'right' ? 'flex-row-reverse' : ''
      } ${active ? 'text-orange-700 dark:text-orange-300' : 'text-stone-500 dark:text-stone-400'}`}
    >
      <span>{label}</span>
      {active ? (
        direction === 'asc' ? (
          <ArrowUp className="w-3 h-3 shrink-0" aria-hidden="true" />
        ) : (
          <ArrowDown className="w-3 h-3 shrink-0" aria-hidden="true" />
        )
      ) : (
        <ArrowUpDown className="w-3 h-3 shrink-0 opacity-55" aria-hidden="true" />
      )}
    </button>
  );
}

interface TablePaginationProps {
  page: number;
  pageSize: number;
  totalItems: number;
  onPageChange: (nextPage: number) => void;
  itemLabel?: string;
}

export function TablePagination({
  page,
  pageSize,
  totalItems,
  onPageChange,
  itemLabel = 'items',
}: TablePaginationProps) {
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  if (totalItems <= pageSize) return null;

  const start = (page - 1) * pageSize + 1;
  const end = Math.min(totalItems, page * pageSize);

  return (
    <div className="px-4 py-3 border-t border-stone-200/80 dark:border-[#35241a] bg-stone-50/70 dark:bg-[#120c09]/80 flex flex-wrap items-center justify-between gap-3 text-xs">
      <div className="font-mono tabular-nums text-stone-500 dark:text-stone-400">
        Showing {start}–{end} of {totalItems} {itemLabel}
      </div>
      <div className="flex items-center gap-2">
        <Button
          variant="outline"
          size="xs"
          disabled={page <= 1}
          onClick={() => onPageChange(Math.max(1, page - 1))}
        >
          <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Previous</span>
        </Button>
        <span className="font-mono tabular-nums text-stone-600 dark:text-stone-300 px-1.5">
          Page {page} / {totalPages}
        </span>
        <Button
          variant="outline"
          size="xs"
          disabled={page >= totalPages}
          onClick={() => onPageChange(Math.min(totalPages, page + 1))}
        >
          <span>Next</span>
          <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
        </Button>
      </div>
    </div>
  );
}
