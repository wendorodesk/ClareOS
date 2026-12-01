import { useState } from 'react';
import { Bot, CheckCircle2, CloudUpload, Edit3, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { apiFetch, formatDateTime } from '../../lib/api';
import type { ManagedAiGatewayItem } from '../../types/api';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { FeedbackBanner } from '../ui/FeedbackBanner';
import { FormField, Input, Select, Switch } from '../ui/FormControls';
import { ModalDialog } from '../ui/ModalDialog';
import { useToast } from '../ui/ToastProvider';

interface AiGatewaysSectionProps {
  accountId: string;
  gateways: ManagedAiGatewayItem[];
  cloudflareAvailable: boolean;
  cloudflareError: string | null;
  canWrite: boolean;
  canDelete: boolean;
  loading: boolean;
  onRefresh: () => Promise<void>;
  onSelectForAnalytics: (gatewayId: string) => void;
}

const SYNC_BADGE_CLASS: Record<ManagedAiGatewayItem['syncStatus'], string> = {
  applied: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800',
  saved_only: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800',
  drift: 'bg-orange-50 text-orange-700 border-orange-200 dark:bg-orange-950/40 dark:text-orange-300 dark:border-orange-800',
  error: 'bg-red-50 text-red-700 border-red-200 dark:bg-red-950/40 dark:text-red-300 dark:border-red-800',
  cloudflare_only: 'bg-zinc-100 text-zinc-700 border-zinc-200 dark:bg-zinc-800 dark:text-zinc-300 dark:border-zinc-700',
};

const SYNC_LABEL: Record<ManagedAiGatewayItem['syncStatus'], string> = {
  applied: 'Applied & Verified on Cloudflare',
  saved_only: 'Saved in ClareOS (Not Applied)',
  drift: 'Config Drift Detected',
  error: 'Cloudflare Apply Failed',
  cloudflare_only: 'Discovered on Cloudflare',
};

export function AiGatewaysSection({
  accountId,
  gateways,
  cloudflareAvailable,
  cloudflareError,
  canWrite,
  canDelete,
  loading,
  onRefresh,
  onSelectForAnalytics,
}: AiGatewaysSectionProps) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);

  // Create form state
  const [newId, setNewId] = useState('');
  const [newCacheTtl, setNewCacheTtl] = useState('300');
  const [newCollectLogs, setNewCollectLogs] = useState(true);
  const [newCacheInvalidate, setNewCacheInvalidate] = useState(true);
  const [newRateLimit, setNewRateLimit] = useState('0');
  const [newRateInterval, setNewRateInterval] = useState('60');
  const [newRateTechnique, setNewRateTechnique] = useState<'fixed' | 'sliding'>('fixed');
  const [applyImmediately, setApplyImmediately] = useState(true);

  // Edit modal state
  const [editingGw, setEditingGw] = useState<ManagedAiGatewayItem | null>(null);
  const [editCollectLogs, setEditCollectLogs] = useState(true);
  const [editCacheInvalidate, setEditCacheInvalidate] = useState(true);
  const [editCacheTtl, setEditCacheTtl] = useState('0');
  const [editRateLimit, setEditRateLimit] = useState('0');
  const [editRateInterval, setEditRateInterval] = useState('60');
  const [editRateTechnique, setEditRateTechnique] = useState<'fixed' | 'sliding'>('fixed');
  const [editApplyToCf, setEditApplyToCf] = useState(true);

  // Logs inspection & delete state
  const [selectedLogsGw, setSelectedLogsGw] = useState('');
  const [gatewayLogs, setGatewayLogs] = useState<Array<Record<string, unknown>>>([]);
  const [confirmDeleteGw, setConfirmDeleteGw] = useState<string | null>(null);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accountId || !newId.trim()) return;
    setBusy(true);
    try {
      await apiFetch(`/api/ai/cloudflare/${accountId}/gateways`, {
        method: 'POST',
        body: JSON.stringify({
          id: newId.trim(),
          collectLogs: newCollectLogs,
          cacheInvalidateOnUpdate: newCacheInvalidate,
          cacheTtl: Number(newCacheTtl) || 0,
          rateLimitingLimit: Number(newRateLimit) || 0,
          rateLimitingInterval: Number(newRateInterval) || 0,
          rateLimitingTechnique: newRateTechnique,
          applyToCloudflare: applyImmediately,
        }),
      });
      toast.success(
        applyImmediately
          ? `AI Gateway "${newId.trim()}" created and verified on Cloudflare.`
          : `AI Gateway profile "${newId.trim()}" saved in ClareOS.`
      );
      setNewId('');
      await onRefresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to create AI Gateway');
    } finally {
      setBusy(false);
    }
  };

  const openEditModal = (gw: ManagedAiGatewayItem) => {
    const cfg = gw.savedConfig || gw.appliedConfig;
    setEditingGw(gw);
    setEditCollectLogs(cfg?.collectLogs ?? gw.cloudflare?.collect_logs ?? true);
    setEditCacheInvalidate(
      cfg?.cacheInvalidateOnUpdate ?? gw.cloudflare?.cache_invalidate_on_update ?? true
    );
    setEditCacheTtl(String(cfg?.cacheTtl ?? gw.cloudflare?.cache_ttl ?? 0));
    setEditRateLimit(String(cfg?.rateLimitingLimit ?? gw.cloudflare?.rate_limiting_limit ?? 0));
    setEditRateInterval(String(cfg?.rateLimitingInterval ?? gw.cloudflare?.rate_limiting_interval ?? 60));
    setEditRateTechnique(
      cfg?.rateLimitingTechnique ?? gw.cloudflare?.rate_limiting_technique ?? 'fixed'
    );
    setEditApplyToCf(true);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accountId || !editingGw) return;
    setBusy(true);
    try {
      await apiFetch(
        `/api/ai/cloudflare/${accountId}/gateways/${encodeURIComponent(editingGw.id)}`,
        {
          method: 'PUT',
          body: JSON.stringify({
            collectLogs: editCollectLogs,
            cacheInvalidateOnUpdate: editCacheInvalidate,
            cacheTtl: Number(editCacheTtl) || 0,
            rateLimitingLimit: Number(editRateLimit) || 0,
            rateLimitingInterval: Number(editRateInterval) || 0,
            rateLimitingTechnique: editRateTechnique,
            applyToCloudflare: editApplyToCf,
          }),
        }
      );
      toast.success(
        editApplyToCf
          ? `Updated AI Gateway "${editingGw.id}" on Cloudflare.`
          : `Saved draft configuration for "${editingGw.id}" in ClareOS.`
      );
      setEditingGw(null);
      await onRefresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to update AI Gateway');
    } finally {
      setBusy(false);
    }
  };

  const handleSyncToCloudflare = async (gatewayId: string) => {
    if (!accountId) return;
    setBusy(true);
    try {
      await apiFetch(
        `/api/ai/cloudflare/${accountId}/gateways/${encodeURIComponent(gatewayId)}/sync`,
        { method: 'POST' }
      );
      toast.success(`Applied & verified "${gatewayId}" on Cloudflare.`);
      await onRefresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to sync AI Gateway');
    } finally {
      setBusy(false);
    }
  };

  const handleInspectLogs = async (gatewayId: string) => {
    if (!accountId) return;
    setSelectedLogsGw(gatewayId);
    try {
      const res = await apiFetch<{ logs: Array<Record<string, unknown>> }>(
        `/api/ai/cloudflare/${accountId}/gateways/${encodeURIComponent(gatewayId)}/logs`
      );
      setGatewayLogs(res.logs || []);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to load AI Gateway logs');
      setGatewayLogs([]);
    }
  };

  const handleDelete = async () => {
    if (!accountId || !confirmDeleteGw) return;
    setBusy(true);
    try {
      await apiFetch(
        `/api/ai/cloudflare/${accountId}/gateways/${encodeURIComponent(confirmDeleteGw)}`,
        { method: 'DELETE', body: JSON.stringify({ confirm: true }) }
      );
      toast.success(`Deleted AI Gateway "${confirmDeleteGw}".`);
      if (selectedLogsGw === confirmDeleteGw) {
        setSelectedLogsGw('');
        setGatewayLogs([]);
      }
      setConfirmDeleteGw(null);
      await onRefresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to delete AI Gateway');
      setConfirmDeleteGw(null);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5 text-xs">
      {!cloudflareAvailable && cloudflareError && (
        <FeedbackBanner variant="warning" message={`Cloudflare AI Gateway API error: ${cloudflareError}`} />
      )}

      {canWrite && (
        <Card padding="md" className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-zinc-950 dark:text-zinc-50">
                Create or Stage AI Gateway
              </h2>
              <p className="text-zinc-500 dark:text-zinc-400">
                Configure caching, log collection, and rate limits. Apply immediately to Cloudflare or stage in ClareOS first.
              </p>
            </div>
          </div>

          <form onSubmit={handleCreate} className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
            <FormField label="Gateway ID" className="sm:col-span-3">
              <Input
                type="text"
                compact
                mono
                required
                aria-label="AI Gateway ID"
                value={newId}
                onChange={(e) => setNewId(e.target.value)}
                placeholder="clareos-prod-gateway"
              />
            </FormField>

            <FormField label="Cache TTL (sec)" className="sm:col-span-2">
              <Input
                type="number"
                compact
                mono
                min={0}
                max={2592000}
                value={newCacheTtl}
                onChange={(e) => setNewCacheTtl(e.target.value)}
              />
            </FormField>

            <FormField label="Rate Limit (reqs)" className="sm:col-span-2">
              <Input
                type="number"
                compact
                mono
                min={0}
                value={newRateLimit}
                onChange={(e) => setNewRateLimit(e.target.value)}
              />
            </FormField>

            <FormField label="Window (sec)" className="sm:col-span-2">
              <Input
                type="number"
                compact
                mono
                min={0}
                value={newRateInterval}
                onChange={(e) => setNewRateInterval(e.target.value)}
              />
            </FormField>

            <FormField label="Technique" className="sm:col-span-3">
              <Select
                value={newRateTechnique}
                onChange={(e) => setNewRateTechnique(e.target.value as 'fixed' | 'sliding')}
              >
                <option value="fixed">Fixed window</option>
                <option value="sliding">Sliding window</option>
              </Select>
            </FormField>

            <div className="sm:col-span-8 flex flex-wrap items-center gap-5 pt-1">
              <Switch
                checked={newCollectLogs}
                onChange={setNewCollectLogs}
                label="Collect logs"
              />
              <Switch
                checked={newCacheInvalidate}
                onChange={setNewCacheInvalidate}
                label="Cache invalidate on update"
              />
              <Switch
                checked={applyImmediately}
                onChange={setApplyImmediately}
                label="Apply to Cloudflare immediately"
              />
            </div>

            <div className="sm:col-span-4 flex justify-end">
              <Button type="submit" variant="primary" size="sm" loading={busy || loading}>
                <Plus className="w-3.5 h-3.5" />
                <span>{applyImmediately ? 'Create & Apply Gateway' : 'Save in ClareOS'}</span>
              </Button>
            </div>
          </form>
        </Card>
      )}

      <Card padding="none" className="overflow-hidden">
        <div className="px-4 py-3 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Bot className="w-4 h-4 text-orange-600" />
            <h3 className="text-sm font-semibold text-zinc-950 dark:text-zinc-50">AI Gateways</h3>
          </div>
          <Button variant="ghost" size="xs" onClick={() => void onRefresh()} loading={loading}>
            <RefreshCw className="w-3.5 h-3.5" />
          </Button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50/80 dark:bg-zinc-950/60 text-zinc-500 dark:text-zinc-400">
                <th className="py-2.5 px-3 font-medium">Gateway ID</th>
                <th className="py-2.5 px-3 font-medium">Cloudflare Sync Status</th>
                <th className="py-2.5 px-3 font-medium">Cache &amp; Logs</th>
                <th className="py-2.5 px-3 font-medium">Rate Limit</th>
                <th className="py-2.5 px-3 font-medium">Last Verified</th>
                <th className="py-2.5 px-3 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
              {gateways.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-zinc-500 dark:text-zinc-400">
                    No AI Gateways configured or discovered on this account.
                  </td>
                </tr>
              ) : (
                gateways.map((gw) => {
                  const activeCfg = gw.savedConfig || gw.appliedConfig;
                  return (
                    <tr key={gw.id} className="hover:bg-zinc-50/90 dark:hover:bg-zinc-800/40 transition-colors">
                      <td className="py-2.5 px-3 font-mono font-medium text-zinc-950 dark:text-zinc-50">
                        <div>{gw.id}</div>
                        {gw.lastError && (
                          <div className="text-[11px] font-sans text-red-600 dark:text-red-400 mt-0.5 max-w-xs truncate">
                            {gw.lastError}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-3">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] font-medium ${SYNC_BADGE_CLASS[gw.syncStatus]}`}
                        >
                          {gw.syncStatus === 'applied' && <CheckCircle2 className="w-3 h-3" />}
                          {SYNC_LABEL[gw.syncStatus]}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 font-mono text-zinc-700 dark:text-zinc-300">
                        TTL: {activeCfg?.cacheTtl ?? 0}s | Logs: {activeCfg?.collectLogs ? 'On' : 'Off'}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-zinc-700 dark:text-zinc-300">
                        {activeCfg?.rateLimitingLimit
                          ? `${activeCfg.rateLimitingLimit} / ${activeCfg.rateLimitingInterval ?? 60}s (${activeCfg.rateLimitingTechnique})`
                          : 'Unlimited'}
                      </td>
                      <td className="py-2.5 px-3 font-mono tabular-nums text-zinc-500 dark:text-zinc-400">
                        {gw.lastVerifiedAt ? formatDateTime(gw.lastVerifiedAt) : '—'}
                      </td>
                      <td className="py-2.5 px-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          {canWrite && (gw.syncStatus === 'saved_only' || gw.syncStatus === 'drift' || gw.syncStatus === 'error') && (
                            <Button
                              variant="primary"
                              size="xs"
                              onClick={() => void handleSyncToCloudflare(gw.id)}
                              disabled={busy}
                            >
                              <CloudUpload className="w-3 h-3" />
                              <span>Apply</span>
                            </Button>
                          )}
                          {canWrite && (
                            <Button variant="outline" size="xs" onClick={() => openEditModal(gw)}>
                              <Edit3 className="w-3 h-3" />
                              <span>Edit</span>
                            </Button>
                          )}
                          <Button variant="outline" size="xs" onClick={() => void handleInspectLogs(gw.id)}>
                            Logs
                          </Button>
                          <Button variant="outline" size="xs" onClick={() => onSelectForAnalytics(gw.id)}>
                            Metrics
                          </Button>
                          {canDelete && (
                            <Button
                              variant="ghost"
                              size="xs"
                              onClick={() => setConfirmDeleteGw(gw.id)}
                              className="text-red-600 dark:text-red-400"
                              aria-label={`Delete gateway ${gw.id}`}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {selectedLogsGw && (
        <Card padding="md" className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-zinc-950 dark:text-zinc-50">
              Recent Gateway Logs — {selectedLogsGw}
            </h3>
            <Button variant="ghost" size="xs" onClick={() => setSelectedLogsGw('')}>
              Close
            </Button>
          </div>
          <pre className="p-3 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 font-mono text-[11px] whitespace-pre-wrap break-all max-h-72 overflow-y-auto">
            {gatewayLogs.length === 0
              ? 'No logs recorded for this AI Gateway yet.'
              : JSON.stringify(gatewayLogs, null, 2)}
          </pre>
        </Card>
      )}

      <ModalDialog
        open={editingGw !== null}
        onClose={() => !busy && setEditingGw(null)}
        title={`Edit AI Gateway — ${editingGw?.id || ''}`}
        subtitle="Updates preserve existing Cloudflare gateway properties unless changed below."
      >
        <form onSubmit={handleSaveEdit} className="space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <FormField label="Cache TTL (seconds)">
              <Input
                type="number"
                min={0}
                max={2592000}
                value={editCacheTtl}
                onChange={(e) => setEditCacheTtl(e.target.value)}
              />
            </FormField>
            <FormField label="Rate Limit Technique">
              <Select
                value={editRateTechnique}
                onChange={(e) => setEditRateTechnique(e.target.value as 'fixed' | 'sliding')}
              >
                <option value="fixed">Fixed window</option>
                <option value="sliding">Sliding window</option>
              </Select>
            </FormField>
            <FormField label="Rate Limit (max requests)">
              <Input
                type="number"
                min={0}
                value={editRateLimit}
                onChange={(e) => setEditRateLimit(e.target.value)}
              />
            </FormField>
            <FormField label="Rate Limit Interval (sec)">
              <Input
                type="number"
                min={0}
                value={editRateInterval}
                onChange={(e) => setEditRateInterval(e.target.value)}
              />
            </FormField>
          </div>

          <div className="space-y-2">
            <Switch checked={editCollectLogs} onChange={setEditCollectLogs} label="Collect request logs" />
            <Switch
              checked={editCacheInvalidate}
              onChange={setEditCacheInvalidate}
              label="Invalidate cache on settings update"
            />
            <Switch
              checked={editApplyToCf}
              onChange={setEditApplyToCf}
              label="Apply changes immediately to Cloudflare (uncheck to save locally only)"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" size="sm" onClick={() => setEditingGw(null)} disabled={busy}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="sm" loading={busy}>
              {editApplyToCf ? 'Save & Apply to Cloudflare' : 'Save Locally in ClareOS'}
            </Button>
          </div>
        </form>
      </ModalDialog>

      <ConfirmDialog
        open={confirmDeleteGw !== null}
        onClose={() => !busy && setConfirmDeleteGw(null)}
        onConfirm={() => void handleDelete()}
        busy={busy}
        variant="danger"
        title="Delete AI Gateway"
        message="This permanently deletes the AI Gateway from Cloudflare and removes its ClareOS profile."
        detail={confirmDeleteGw || undefined}
        confirmLabel="Delete Gateway"
      />
    </div>
  );
}
