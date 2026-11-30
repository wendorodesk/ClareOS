import { Search, X } from 'lucide-react';
import type { PaletteEntry } from './navigation';

interface CommandPaletteProps {
  open: boolean;
  query: string;
  activeIdx: number;
  entries: PaletteEntry[];
  onClose: () => void;
  onQueryChange: (q: string) => void;
  onActiveIdxChange: (idx: number) => void;
}

export function CommandPalette({
  open,
  query,
  activeIdx,
  entries,
  onClose,
  onQueryChange,
  onActiveIdxChange,
}: CommandPaletteProps) {
  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Quick command palette"
      className="fixed inset-0 z-50 bg-stone-950/65 backdrop-blur-[2px] flex items-start justify-center pt-[10vh] p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl bg-white dark:bg-[#16100c] border border-stone-200 dark:border-[#3d291d] rounded-2xl overflow-hidden shadow-popover"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 py-3 border-b border-stone-200 dark:border-[#35241a] flex items-center gap-3">
          <Search className="w-4 h-4 text-orange-600 dark:text-orange-400 shrink-0" aria-hidden="true" />
          <input
            type="text"
            autoFocus
            aria-label="Search commands, views, settings, documentation, accounts, and projects"
            value={query}
            onChange={(e) => {
              onQueryChange(e.target.value);
              onActiveIdxChange(0);
            }}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') {
                e.preventDefault();
                onActiveIdxChange(Math.min(Math.max(entries.length - 1, 0), activeIdx + 1));
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                onActiveIdxChange(Math.max(0, activeIdx - 1));
              } else if (e.key === 'Enter' && entries[activeIdx]) {
                e.preventDefault();
                entries[activeIdx].onSelect();
              }
            }}
            placeholder="Search pages, settings, documentation, accounts, projects, or actions..."
            className="w-full bg-transparent text-sm text-stone-900 dark:text-white placeholder:text-stone-400 focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg text-stone-400 hover:text-stone-600 dark:hover:text-stone-200"
            aria-label="Close command palette"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="max-h-80 overflow-y-auto divide-y divide-stone-100 dark:divide-[#2a1d15]">
          {entries.length === 0 ? (
            <div className="py-10 text-center text-xs text-stone-500">
              No matching views, settings, docs, or actions found.
            </div>
          ) : (
            entries.map((entry, idx) => {
              const selected = idx === activeIdx;
              return (
                <button
                  key={entry.id}
                  type="button"
                  onMouseEnter={() => onActiveIdxChange(idx)}
                  onClick={entry.onSelect}
                  className={`w-full px-4 py-2.5 text-left flex items-center justify-between gap-4 text-xs transition-colors ${
                    selected
                      ? 'bg-orange-50 dark:bg-orange-500/15 text-orange-900 dark:text-orange-100'
                      : 'hover:bg-orange-50/50 dark:hover:bg-orange-500/10'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="font-medium text-stone-900 dark:text-white truncate">{entry.title}</div>
                    <div className="text-[11px] text-stone-500 dark:text-stone-400 truncate">
                      {entry.subtitle}
                    </div>
                  </div>
                  <span className="text-[11px] font-medium px-2 py-0.5 rounded bg-orange-100/80 dark:bg-orange-500/20 text-orange-800 dark:text-orange-300 whitespace-nowrap shrink-0">
                    {entry.category}
                  </span>
                </button>
              );
            })
          )}
        </div>
        <div className="px-4 py-2 bg-stone-50 dark:bg-[#120c09] border-t border-stone-200 dark:border-[#35241a] flex items-center justify-between text-[11px] text-stone-500">
          <span>Use arrow keys to navigate · Enter to open · Ctrl/Cmd+B toggles sidebar</span>
          <span>Esc to close</span>
        </div>
      </div>
    </div>
  );
}
