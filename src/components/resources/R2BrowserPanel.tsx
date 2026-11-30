import type React from 'react';
import { Download, HardDrive, Trash2, Upload, X } from 'lucide-react';
import { formatDateTime } from '../../lib/api';
import { Button } from '../ui/Button';
import { Card, SectionCard } from '../ui/Card';
import { Input } from '../ui/FormControls';

interface R2BrowserPanelProps {
  selectedAccountId: string;
  bucket: { name: string };
  prefix: string;
  onPrefixChange: (val: string) => void;
  objects: Array<{ key: string; size: number; uploaded?: string }>;
  inlineKey: string;
  onInlineKeyChange: (val: string) => void;
  inlineContent: string;
  onInlineContentChange: (val: string) => void;
  busy: boolean;
  canWrite: boolean;
  onSearch: () => void;
  onFileUpload: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onInlinePut: (e: React.FormEvent) => void;
  onDeleteObject: (key: string) => void;
  onClose: () => void;
}

export function R2BrowserPanel({
  selectedAccountId,
  bucket,
  prefix,
  onPrefixChange,
  objects,
  inlineKey,
  onInlineKeyChange,
  inlineContent,
  onInlineContentChange,
  busy,
  canWrite,
  onSearch,
  onFileUpload,
  onInlinePut,
  onDeleteObject,
  onClose,
}: R2BrowserPanelProps) {
  return (
    <SectionCard
      title={`R2 Object Browser — ${bucket.name}`}
      icon={HardDrive}
      actions={
        <>
          <Input
            type="text"
            compact
            mono
            aria-label="R2 object prefix"
            value={prefix}
            onChange={(e) => onPrefixChange(e.target.value)}
            placeholder="Key prefix..."
            className="w-40"
          />
          <Button variant="outline" size="sm" onClick={onSearch} disabled={busy}>
            Search
          </Button>
          {canWrite && (
            <label className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-lg bg-gradient-to-r from-orange-700 via-orange-600 to-amber-600 text-white font-medium cursor-pointer hover:from-orange-600 hover:via-orange-500 hover:to-amber-500 transition-all shadow-sm whitespace-nowrap">
              <Upload className="w-3.5 h-3.5" />
              <span>Upload File</span>
              <input type="file" onChange={onFileUpload} className="hidden" />
            </label>
          )}
          <Button variant="ghost" size="sm" onClick={onClose} aria-label="Close R2 browser">
            <X className="w-4 h-4" />
          </Button>
        </>
      }
    >
      <div className="space-y-4 text-xs">
        {canWrite && (
          <Card variant="compact" padding="sm">
            <form onSubmit={onInlinePut} className="grid grid-cols-1 md:grid-cols-12 gap-2 items-center">
              <Input
                type="text"
                required
                compact
                mono
                aria-label="Object key"
                value={inlineKey}
                onChange={(e) => onInlineKeyChange(e.target.value)}
                placeholder="config/settings.json"
                className="md:col-span-4"
              />
              <Input
                type="text"
                required
                compact
                mono
                aria-label="Object text content"
                value={inlineContent}
                onChange={(e) => onInlineContentChange(e.target.value)}
                placeholder='{"featureFlag":true}'
                className="md:col-span-6"
              />
              <Button type="submit" variant="secondary" size="sm" disabled={busy} className="md:col-span-2">
                Create Text Object
              </Button>
            </form>
          </Card>
        )}

        <div className="overflow-x-auto border border-stone-200/80 dark:border-[#35241a] rounded-xl">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-stone-200 dark:border-[#35241a] bg-orange-50/50 dark:bg-[#120c09] text-stone-500 dark:text-stone-400">
                <th className="py-2.5 px-3 font-medium">Object Key</th>
                <th className="py-2.5 px-3 font-medium">Size</th>
                <th className="py-2.5 px-3 font-medium">Uploaded</th>
                <th className="py-2.5 px-3 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100 dark:divide-[#2a1d15]">
              {objects.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-8 text-center text-stone-500 dark:text-stone-400">
                    {busy ? 'Loading objects...' : 'No objects found in bucket.'}
                  </td>
                </tr>
              ) : (
                objects.map((obj) => (
                  <tr key={obj.key} className="hover:bg-orange-50/40 dark:hover:bg-[#221710]/60">
                    <td className="py-2.5 px-3 font-mono font-medium text-stone-900 dark:text-white">{obj.key}</td>
                    <td className="py-2.5 px-3 font-mono tabular-nums text-stone-500 dark:text-stone-400">
                      {obj.size} B
                    </td>
                    <td className="py-2.5 px-3 font-mono tabular-nums text-stone-500 dark:text-stone-400 whitespace-nowrap">
                      {obj.uploaded ? formatDateTime(obj.uploaded) : '—'}
                    </td>
                    <td className="py-2.5 px-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <a
                          href={`/api/resources/${selectedAccountId}/r2/${encodeURIComponent(bucket.name)}/object?key=${encodeURIComponent(obj.key)}`}
                          download
                          className="min-h-[30px] inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-md border border-stone-200 dark:border-[#3d291d] hover:bg-orange-50/50 dark:hover:bg-[#261a13]"
                        >
                          <Download className="w-3 h-3" />
                          <span>Download</span>
                        </a>
                        {canWrite && (
                          <Button
                            variant="ghost"
                            size="xs"
                            onClick={() => onDeleteObject(obj.key)}
                            aria-label={`Delete R2 object ${obj.key}`}
                            className="text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </SectionCard>
  );
}
