import type React from 'react';
import { Play, Sparkles, Table2, X } from 'lucide-react';
import { CodeEditor } from '../CodeEditor';
import { Button } from '../ui/Button';
import { SectionCard } from '../ui/Card';
import { Input } from '../ui/FormControls';

interface D1ConsolePanelProps {
  database: { uuid: string; name: string };
  tables: Array<{ name: string; type: string; sql?: string }>;
  sql: string;
  onSqlChange: (sql: string) => void;
  queryLoading: boolean;
  onRunQuery: (sqlOverride?: string) => void;
  results: Array<{ results: Array<Record<string, unknown>>; meta?: Record<string, unknown> }> | null;
  canUseAi: boolean;
  aiSqlPrompt: string;
  onAiSqlPromptChange: (val: string) => void;
  aiSqlLoading: boolean;
  onAiSqlBuild: (e: React.FormEvent) => void;
  onClose: () => void;
}

export function D1ConsolePanel({
  database,
  tables,
  sql,
  onSqlChange,
  queryLoading,
  onRunQuery,
  results,
  canUseAi,
  aiSqlPrompt,
  onAiSqlPromptChange,
  aiSqlLoading,
  onAiSqlBuild,
  onClose,
}: D1ConsolePanelProps) {
  const firstQueryRows = results?.[0]?.results || [];
  const firstQueryCols = firstQueryRows.length > 0 ? Object.keys(firstQueryRows[0]) : [];

  return (
    <SectionCard
      title={`D1 SQL Console — ${database.name}`}
      description={database.uuid}
      icon={Table2}
      noPadding
      actions={
        <>
          <Button variant="primary" size="sm" onClick={() => onRunQuery()} loading={queryLoading}>
            <Play className="w-3.5 h-3.5" />
            <span>{queryLoading ? 'Executing...' : 'Execute SQL'}</span>
          </Button>
          <Button variant="ghost" size="sm" onClick={onClose} aria-label="Close D1 SQL console">
            <X className="w-4 h-4" />
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-1 lg:grid-cols-12">
        <div className="lg:col-span-3 border-b lg:border-b-0 lg:border-r border-stone-200 dark:border-[#35241a] bg-orange-50/30 dark:bg-[#120c09] p-3.5 space-y-2 text-xs">
          <div className="font-semibold text-stone-700 dark:text-stone-300">Schema ({tables.length})</div>
          <div className="space-y-1 max-h-64 overflow-y-auto">
            {tables.length === 0 ? (
              <p className="text-stone-400">No user tables found.</p>
            ) : (
              tables.map((t) => (
                <button
                  key={`${t.type}-${t.name}`}
                  type="button"
                  onClick={() => {
                    const q = `SELECT * FROM "${t.name.replace(/"/g, '""')}" LIMIT 50;`;
                    onSqlChange(q);
                  }}
                  className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-white dark:hover:bg-[#221710] font-mono truncate flex items-center justify-between transition-colors"
                >
                  <span className="truncate text-stone-800 dark:text-stone-200">{t.name}</span>
                  <span className="text-[10px] text-stone-400">{t.type}</span>
                </button>
              ))
            )}
          </div>
        </div>

        <div className="lg:col-span-9 flex flex-col">
          {canUseAi && (
            <div className="p-3 border-b border-stone-200 dark:border-[#35241a] bg-violet-50/50 dark:bg-violet-950/20">
              <form
                onSubmit={onAiSqlBuild}
                className="flex flex-wrap sm:flex-nowrap items-center gap-2 text-xs"
              >
                <Sparkles className="w-3.5 h-3.5 text-violet-600 dark:text-violet-400 shrink-0" />
                <Input
                  type="text"
                  compact
                  aria-label="Ask Gemini to generate SQL"
                  value={aiSqlPrompt}
                  onChange={(e) => onAiSqlPromptChange(e.target.value)}
                  placeholder="Ask Gemini to write SQL from schema (e.g. count failed deployments per day)"
                  className="flex-1 min-w-0"
                />
                <Button
                  type="submit"
                  variant="secondary"
                  size="xs"
                  disabled={aiSqlLoading || !aiSqlPrompt.trim()}
                  loading={aiSqlLoading}
                >
                  {aiSqlLoading ? 'Generating...' : 'Generate SQL'}
                </Button>
              </form>
            </div>
          )}

          <CodeEditor
            value={sql}
            onChange={onSqlChange}
            language="sql"
            minHeight="160px"
            onSaveShortcut={() => onRunQuery()}
          />

          {results && (
            <div className="p-4 border-t border-stone-200 dark:border-[#35241a] space-y-2 text-xs overflow-x-auto">
              <div className="text-[11px] font-mono tabular-nums text-stone-500 dark:text-stone-400">
                Rows returned: {firstQueryRows.length}
                {results[0]?.meta?.duration !== undefined
                  ? ` · Duration: ${String(results[0].meta.duration)}ms`
                  : ''}
              </div>
              {firstQueryRows.length > 0 ? (
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-stone-200 dark:border-[#35241a] text-stone-500 dark:text-stone-400">
                      {firstQueryCols.map((col) => (
                        <th key={col} className="py-1.5 px-2.5 font-mono font-medium whitespace-nowrap">
                          {col}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100 dark:divide-[#2a1d15]">
                    {firstQueryRows.slice(0, 100).map((row, idx) => (
                      <tr key={idx}>
                        {firstQueryCols.map((col) => (
                          <td key={col} className="py-1.5 px-2.5 font-mono text-[11px] max-w-[260px] truncate">
                            {row[col] === null ? <span className="text-stone-400">NULL</span> : String(row[col])}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <div className="text-stone-500 dark:text-stone-400">Statement executed cleanly (0 rows returned).</div>
              )}
            </div>
          )}
        </div>
      </div>
    </SectionCard>
  );
}
