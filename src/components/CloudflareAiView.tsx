import { useCallback, useEffect, useState } from 'react';
import { Bot, Play, Plus, RefreshCw, Search, Sparkles, Trash2 } from 'lucide-react';
import { apiFetch, formatDateTime } from '../lib/api';
import type { CloudflareAccount, PermissionKey, Role } from '../types/api';
import { DocHelpButton } from './ui/DocHelpButton';
import { Button } from './ui/Button';
import { Card, MetricCard } from './ui/Card';
import { ConfirmDialog } from './ui/ConfirmDialog';
import { EmptyState } from './ui/EmptyState';
import { FeedbackBanner } from './ui/FeedbackBanner';
import { Input, Select, Textarea } from './ui/FormControls';
import { PageHeader } from './ui/PageHeader';
import { Tabs, type TabOption } from './ui/Tabs';
import { useToast } from './ui/ToastProvider';

interface CloudflareAiViewProps {
  accounts: CloudflareAccount[];
  userRole: Role;
  userPermissions?: PermissionKey[];
  onOpenDoc?: (docPath: string, anchor?: string | null) => void;
}

type AiTab = 'models' | 'gateways';

interface WorkersAiModel {
  id?: string;
  name: string;
  description?: string;
  task?: { name?: string };
}

interface AiGatewayItem {
  id: string;
  created_at?: string;
  collect_logs?: boolean;
  cache_ttl?: number;
}

export function CloudflareAiView({
  accounts,
  userRole,
  userPermissions,
  onOpenDoc,
}: CloudflareAiViewProps) {
  const toast = useToast();
  const connectedAccounts = accounts.filter((a) => a.status === 'connected');
  const [selectedAccountId, setSelectedAccountId] = useState(
    connectedAccounts.find((a) => a.isDefault)?.id || connectedAccounts[0]?.id || ''
  );
  const [activeTab, setActiveTab] = useState<AiTab>('models');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const canUseAi = userPermissions ? userPermissions.includes('ai.use') : userRole !== 'viewer';
  const canWrite = userPermissions
    ? userPermissions.includes('resources.write')
    : userRole === 'developer' || userRole === 'org_admin' || userRole === 'super_admin';
  const isAdmin = userPermissions
    ? userPermissions.includes('resources.destructive') || userRole === 'org_admin' || userRole === 'super_admin'
    : userRole === 'org_admin' || userRole === 'super_admin';

  // Workers AI state
  const [modelSearch, setModelSearch] = useState('');
  const [models, setModels] = useState<WorkersAiModel[]>([]);
  const [selectedModel, setSelectedModel] = useState('@cf/meta/llama-3.1-8b-instruct');
  const [inferenceJson, setInferenceJson] = useState(
    '{\n  "messages": [\n    { "role": "user", "content": "Summarize Cloudflare Workers edge benefits in two sentences." }\n  ]\n}'
  );
  const [runningInference, setRunningInference] = useState(false);
  const [inferenceResult, setInferenceResult] = useState<unknown>(null);

  // AI Gateway state
  const [gateways, setGateways] = useState<AiGatewayItem[]>([]);
  const [newGatewayId, setNewGatewayId] = useState('');
  const [newGatewayCacheTtl, setNewGatewayCacheTtl] = useState('300');
  const [selectedGatewayId, setSelectedGatewayId] = useState('');
  const [gatewayLogs, setGatewayLogs] = useState<Array<Record<string, unknown>>>([]);
  const [confirmDeleteGw, setConfirmDeleteGw] = useState<string | null>(null);

  useEffect(() => {
    if (!selectedAccountId && connectedAccounts.length > 0) {
      setSelectedAccountId(connectedAccounts.find((a) => a.isDefault)?.id || connectedAccounts[0].id);
    }
  }, [connectedAccounts, selectedAccountId]);

  const loadModels = useCallback(async () => {
    if (!selectedAccountId || !canUseAi) return;
    setLoading(true);
    setError(null);
    try {
      const qs = modelSearch.trim() ? `?search=${encodeURIComponent(modelSearch.trim())}` : '';
      const res = await apiFetch<{ models: WorkersAiModel[] }>(
        `/api/ai/cloudflare/${selectedAccountId}/models${qs}`
      );
      setModels(res.models || []);
      if (res.models && res.models.length > 0 && !selectedModel) {
        setSelectedModel(res.models[0].name);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load Workers AI model catalog');
    } finally {
      setLoading(false);
    }
  }, [selectedAccountId, modelSearch, canUseAi, selectedModel]);

  const loadGateways = useCallback(async () => {
    if (!selectedAccountId || !canUseAi) return;
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<{ gateways: AiGatewayItem[] }>(
        `/api/ai/cloudflare/${selectedAccountId}/gateways`
      );
      setGateways(res.gateways || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to list AI Gateways');
    } finally {
      setLoading(false);
    }
  }, [selectedAccountId, canUseAi]);

  useEffect(() => {
    if (activeTab === 'models') void loadModels();
    else void loadGateways();
  }, [activeTab, loadModels, loadGateways]);

  const handleRunInference = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedAccountId || !selectedModel.trim()) return;
    setRunningInference(true);
    setError(null);
    try {
      const inputObj = JSON.parse(inferenceJson) as Record<string, unknown>;
      const res = await apiFetch<{ model: string; result: unknown }>(
        `/api/ai/cloudflare/${selectedAccountId}/run`,
        {
          method: 'POST',
          body: JSON.stringify({ model: selectedModel.trim(), input: inputObj }),
        }
      );
      setInferenceResult(res.result);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Workers AI inference failed';
      setError(msg);
      toast.error(msg);
    } finally {
      setRunningInference(false);
    }
  };

  const handleCreateGateway = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedAccountId || !newGatewayId.trim()) return;
    setLoading(true);
    try {
      await apiFetch(`/api/ai/cloudflare/${selectedAccountId}/gateways`, {
        method: 'POST',
        body: JSON.stringify({
          id: newGatewayId.trim(),
          collectLogs: true,
          cacheTtl: Number(newGatewayCacheTtl) || 0,
        }),
      });
      setNewGatewayId('');
      toast.success('Created Cloudflare AI Gateway.');
      await loadGateways();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to create AI Gateway');
    } finally {
      setLoading(false);
    }
  };

  const handleInspectGatewayLogs = async (gatewayId: string) => {
    if (!selectedAccountId) return;
    setSelectedGatewayId(gatewayId);
    try {
      const res = await apiFetch<{ logs: Array<Record<string, unknown>> }>(
        `/api/ai/cloudflare/${selectedAccountId}/gateways/${encodeURIComponent(gatewayId)}/logs`
      );
      setGatewayLogs(res.logs || []);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to load AI Gateway logs');
      setGatewayLogs([]);
    }
  };

  const handleDeleteGateway = async () => {
    if (!selectedAccountId || !confirmDeleteGw) return;
    setLoading(true);
    try {
      await apiFetch(
        `/api/ai/cloudflare/${selectedAccountId}/gateways/${encodeURIComponent(confirmDeleteGw)}`,
        { method: 'DELETE', body: JSON.stringify({ confirm: true }) }
      );
      toast.success(`Deleted AI Gateway "${confirmDeleteGw}".`);
      setConfirmDeleteGw(null);
      if (selectedGatewayId === confirmDeleteGw) {
        setSelectedGatewayId('');
        setGatewayLogs([]);
      }
      await loadGateways();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to delete AI Gateway');
      setConfirmDeleteGw(null);
    } finally {
      setLoading(false);
    }
  };

  const tabs: Array<TabOption<AiTab>> = [
    { id: 'models', label: 'Workers AI Catalog & Sandbox', icon: Sparkles, badge: models.length || undefined },
    { id: 'gateways', label: 'AI Gateways & Logs', icon: Bot, badge: gateways.length || undefined },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Compute & Edge Code"
        title="Workers AI & AI Gateways"
        description="Browse Cloudflare Workers AI models, test quota-protected inference, and inspect AI Gateway caches and request logs."
        actions={
          <>
            <DocHelpButton
              label="AI Integration Guide"
              onClick={onOpenDoc ? () => onOpenDoc('user-guide/ai-features.md') : undefined}
            />
            <Select
              aria-label="Target Cloudflare account"
              value={selectedAccountId}
              onChange={(e) => setSelectedAccountId(e.target.value)}
              className="w-full sm:w-auto sm:min-w-[200px]"
            >
              {connectedAccounts.length === 0 && <option value="">No connected accounts</option>}
              {connectedAccounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.alias || a.accountName}
                </option>
              ))}
            </Select>
            <Button
              variant="outline"
              size="md"
              disabled={!selectedAccountId || loading}
              onClick={() => (activeTab === 'models' ? void loadModels() : void loadGateways())}
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </Button>
          </>
        }
      />

      {error && <FeedbackBanner variant="error" message={error} onDismiss={() => setError(null)} />}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <MetricCard variant="neutral" icon={Sparkles} label="Catalog Models Loaded" value={models.length} />
        <MetricCard variant="neutral" icon={Bot} label="Configured AI Gateways" value={gateways.length} />
      </div>

      <Tabs variant="segmented" tabs={tabs} activeTab={activeTab} onChange={setActiveTab} ariaLabel="Cloudflare AI views" />

      {connectedAccounts.length === 0 || !canUseAi ? (
        <Card padding="none">
          <EmptyState
            icon={Bot}
            title={!canUseAi ? 'AI access restricted for your role' : 'No connected Cloudflare accounts'}
            description={
              !canUseAi
                ? 'Request ai.use permission from your organization administrator to test Workers AI models and gateways.'
                : 'Connect a Cloudflare account to browse Workers AI models and manage AI Gateways.'
            }
          />
        </Card>
      ) : activeTab === 'models' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 text-xs">
          <Card padding="md" className="lg:col-span-5 space-y-3">
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <Input
                  type="text"
                  compact
                  aria-label="Filter Workers AI models"
                  value={modelSearch}
                  onChange={(e) => setModelSearch(e.target.value)}
                  placeholder="Search models (llama, mistral, bge)..."
                  className="pl-8"
                />
              </div>
              <Button variant="outline" size="sm" onClick={() => void loadModels()} loading={loading}>
                Search
              </Button>
            </div>
            <div className="border border-zinc-200 dark:border-zinc-800 rounded-xl max-h-96 overflow-y-auto divide-y divide-zinc-100 dark:divide-zinc-800/80">
              {models.length === 0 ? (
                <div className="p-6 text-center text-zinc-500 dark:text-zinc-400">
                  {loading ? 'Loading models...' : 'No Workers AI models matched.'}
                </div>
              ) : (
                models.slice(0, 60).map((m) => (
                  <button
                    key={m.name}
                    type="button"
                    onClick={() => setSelectedModel(m.name)}
                    className={`w-full text-left px-3 py-2.5 transition-colors border-l-2 ${
                      selectedModel === m.name
                        ? 'border-l-orange-600 bg-orange-50/60 dark:bg-orange-500/10'
                        : 'border-l-transparent hover:bg-zinc-50 dark:hover:bg-zinc-800/40'
                    }`}
                  >
                    <div className="font-mono font-medium text-zinc-950 dark:text-zinc-50 truncate">{m.name}</div>
                    {m.task?.name && (
                      <div className="text-[11px] text-orange-600 dark:text-orange-400 mt-0.5">{m.task.name}</div>
                    )}
                  </button>
                ))
              )}
            </div>
          </Card>

          <Card padding="md" className="lg:col-span-7 space-y-4">
            <div>
              <h2 className="text-sm font-semibold text-zinc-950 dark:text-zinc-50">
                Quota-Protected Inference Sandbox
              </h2>
              <p className="text-zinc-500 dark:text-zinc-400 mt-0.5">
                Enforces per-organization daily AI usage quotas and rate limits before calling Cloudflare Workers AI.
              </p>
            </div>
            <form onSubmit={handleRunInference} className="space-y-3">
              <Input
                type="text"
                required
                mono
                aria-label="Target Workers AI model"
                value={selectedModel}
                onChange={(e) => setSelectedModel(e.target.value)}
                placeholder="@cf/meta/llama-3.1-8b-instruct"
              />
              <Textarea
                rows={7}
                mono
                required
                aria-label="Workers AI JSON input"
                value={inferenceJson}
                onChange={(e) => setInferenceJson(e.target.value)}
              />
              <div className="flex justify-end">
                <Button type="submit" variant="primary" size="sm" loading={runningInference}>
                  <Play className="w-3.5 h-3.5" />
                  <span>Run Inference</span>
                </Button>
              </div>
            </form>

            {inferenceResult !== null && (
              <div className="border-t border-zinc-200 dark:border-zinc-800 pt-3">
                <div className="font-medium text-zinc-700 dark:text-zinc-300 mb-1">Response Payload</div>
                <pre className="p-3 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 font-mono text-[11px] whitespace-pre-wrap break-all max-h-64 overflow-y-auto">
                  {JSON.stringify(inferenceResult, null, 2)}
                </pre>
              </div>
            )}
          </Card>
        </div>
      ) : (
        <div className="space-y-6 text-xs">
          <Card padding="md" className="space-y-4">
            <h2 className="text-sm font-semibold text-zinc-950 dark:text-zinc-50">AI Gateways</h2>
            {canWrite && (
              <form onSubmit={handleCreateGateway} className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                <Input
                  type="text"
                  compact
                  mono
                  required
                  aria-label="AI Gateway ID"
                  value={newGatewayId}
                  onChange={(e) => setNewGatewayId(e.target.value)}
                  placeholder="clareos-prod-gateway"
                  className="sm:col-span-6"
                />
                <Input
                  type="number"
                  compact
                  mono
                  min={0}
                  aria-label="Gateway cache TTL seconds"
                  value={newGatewayCacheTtl}
                  onChange={(e) => setNewGatewayCacheTtl(e.target.value)}
                  placeholder="Cache TTL sec"
                  className="sm:col-span-3"
                />
                <Button type="submit" variant="primary" size="sm" loading={loading} className="sm:col-span-3">
                  <Plus className="w-3.5 h-3.5" />
                  <span>Create Gateway</span>
                </Button>
              </form>
            )}

            <div className="overflow-x-auto border border-zinc-200 dark:border-zinc-800 rounded-xl">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50/80 dark:bg-zinc-950/60 text-zinc-500 dark:text-zinc-400">
                    <th className="py-2.5 px-3 font-medium">Gateway ID</th>
                    <th className="py-2.5 px-3 font-medium">Log Collection</th>
                    <th className="py-2.5 px-3 font-medium">Created</th>
                    <th className="py-2.5 px-3 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
                  {gateways.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="py-6 text-center text-zinc-500 dark:text-zinc-400">
                        No AI Gateways configured on this account.
                      </td>
                    </tr>
                  ) : (
                    gateways.map((gw) => (
                      <tr key={gw.id} className="hover:bg-zinc-50/90 dark:hover:bg-zinc-800/40 transition-colors">
                        <td className="py-2.5 px-3 font-mono font-medium text-zinc-950 dark:text-zinc-50">{gw.id}</td>
                        <td className="py-2.5 px-3 font-mono">{gw.collect_logs ? 'Enabled' : 'Disabled'}</td>
                        <td className="py-2.5 px-3 font-mono tabular-nums text-zinc-500 dark:text-zinc-400">
                          {gw.created_at ? formatDateTime(gw.created_at) : '—'}
                        </td>
                        <td className="py-2.5 px-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <Button variant="outline" size="xs" onClick={() => handleInspectGatewayLogs(gw.id)}>
                              View Logs
                            </Button>
                            {isAdmin && (
                              <Button
                                variant="ghost"
                                size="xs"
                                onClick={() => setConfirmDeleteGw(gw.id)}
                                className="text-red-600 dark:text-red-400"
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
          </Card>

          {selectedGatewayId && (
            <Card padding="md" className="space-y-3">
              <h3 className="text-sm font-semibold text-zinc-950 dark:text-zinc-50">
                Gateway Logs — {selectedGatewayId}
              </h3>
              <pre className="p-3 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 font-mono text-[11px] whitespace-pre-wrap break-all max-h-72 overflow-y-auto">
                {gatewayLogs.length === 0 ? 'No logs recorded for this AI Gateway yet.' : JSON.stringify(gatewayLogs, null, 2)}
              </pre>
            </Card>
          )}
        </div>
      )}

      <ConfirmDialog
        open={confirmDeleteGw !== null}
        onClose={() => !loading && setConfirmDeleteGw(null)}
        onConfirm={handleDeleteGateway}
        busy={loading}
        variant="danger"
        title="Delete AI Gateway"
        message="This permanently removes the AI Gateway and stops log collection/caching for endpoints using its URL."
        detail={confirmDeleteGw || undefined}
        confirmLabel="Delete Gateway"
      />
    </div>
  );
}
