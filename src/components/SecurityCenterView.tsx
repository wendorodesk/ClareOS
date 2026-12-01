import { useCallback, useEffect, useId, useState } from 'react';
import {
  Copy,
  KeyRound,
  Lock,
  Plus,
  RefreshCw,
  Shield,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import { apiFetch, formatDateTime } from '../lib/api';
import type { CloudflareAccount, PermissionKey, Role } from '../types/api';
import { DocHelpButton } from './ui/DocHelpButton';
import { StatusIndicator } from './StatusIndicator';
import { Button } from './ui/Button';
import { Card, MetricCard } from './ui/Card';
import { ConfirmDialog } from './ui/ConfirmDialog';
import { EmptyState } from './ui/EmptyState';
import { FeedbackBanner } from './ui/FeedbackBanner';
import { FormField, Input, Select, Textarea } from './ui/FormControls';
import { ModalDialog } from './ui/ModalDialog';
import { PageHeader } from './ui/PageHeader';
import { Tabs, type TabOption } from './ui/Tabs';
import { useToast } from './ui/ToastProvider';

interface SecurityCenterViewProps {
  accounts: CloudflareAccount[];
  userRole: Role;
  userPermissions?: PermissionKey[];
  onOpenDoc?: (docPath: string, anchor?: string | null) => void;
}

type SecurityTab = 'waf' | 'access' | 'turnstile';

interface ZoneSummary {
  id: string;
  name: string;
  status: string;
}

interface WafRuleDraft {
  expression: string;
  action: 'block' | 'managed_challenge' | 'js_challenge' | 'challenge' | 'log' | 'skip';
  description?: string;
  enabled?: boolean;
}

interface FirewallRuleItem {
  id: string;
  mode: string;
  configuration?: { target?: string; value?: string };
  notes?: string;
}

interface SecurityEventItem {
  action?: string;
  clientCountryName?: string;
  clientIP?: string;
  clientRequestHTTPMethodName?: string;
  clientRequestPath?: string;
  datetime?: string;
  rayName?: string;
  source?: string;
}

interface AccessAppItem {
  id: string;
  name: string;
  domain: string;
  type?: string;
  session_duration?: string;
}

interface AccessPolicyItem {
  id: string;
  name: string;
  decision: string;
  precedence?: number;
}

interface TurnstileWidgetItem {
  sitekey: string;
  name: string;
  mode: string;
  domains: string[];
  created_on?: string;
}

export function SecurityCenterView({
  accounts,
  userRole,
  userPermissions,
  onOpenDoc,
}: SecurityCenterViewProps) {
  const toast = useToast();
  const baseId = useId();
  const connectedAccounts = accounts.filter((a) => a.status === 'connected');
  const [selectedAccountId, setSelectedAccountId] = useState(
    connectedAccounts.find((a) => a.isDefault)?.id || connectedAccounts[0]?.id || ''
  );
  const [activeTab, setActiveTab] = useState<SecurityTab>('waf');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const canManage = userPermissions
    ? userPermissions.includes('security.manage')
    : userRole === 'org_admin' || userRole === 'super_admin';

  // Zones & WAF state
  const [zones, setZones] = useState<ZoneSummary[]>([]);
  const [selectedZoneId, setSelectedZoneId] = useState('');
  const [wafRulesJson, setWafRulesJson] = useState('[]');
  const [firewallRules, setFirewallRules] = useState<FirewallRuleItem[]>([]);
  const [securityEvents, setSecurityEvents] = useState<SecurityEventItem[]>([]);
  const [confirmSaveWaf, setConfirmSaveWaf] = useState(false);
  const [wafSaving, setWafSaving] = useState(false);

  // Add IP firewall rule state
  const [fwMode, setFwMode] = useState<'block' | 'challenge' | 'whitelist' | 'js_challenge' | 'managed_challenge'>('block');
  const [fwTarget, setFwTarget] = useState<'ip' | 'ip_range' | 'country' | 'asn'>('ip');
  const [fwValue, setFwValue] = useState('');
  const [fwNotes, setFwNotes] = useState('');
  const [confirmDeleteFw, setConfirmDeleteFw] = useState<FirewallRuleItem | null>(null);

  // Zero Trust Access config + Apps state
  const [accessTeamDomain, setAccessTeamDomain] = useState('');
  const [accessAudienceTag, setAccessAudienceTag] = useState('');
  const [accessEnabled, setAccessEnabled] = useState(false);
  const [accessEnforceAdmin, setAccessEnforceAdmin] = useState(false);
  const [accessAutoProvision, setAccessAutoProvision] = useState(false);
  const [savingAccessConfig, setSavingAccessConfig] = useState(false);
  const [accessApps, setAccessApps] = useState<AccessAppItem[]>([]);
  const [accessIdps, setAccessIdps] = useState<Array<{ id: string; name: string; type?: string }>>([]);
  const [appName, setAppName] = useState('');
  const [appDomain, setAppDomain] = useState('');
  const [appDuration, setAppDuration] = useState('24h');
  const [confirmDeleteApp, setConfirmDeleteApp] = useState<AccessAppItem | null>(null);

  // Access Policies modal state
  const [policyApp, setPolicyApp] = useState<AccessAppItem | null>(null);
  const [appPolicies, setAppPolicies] = useState<AccessPolicyItem[]>([]);
  const [policyName, setPolicyName] = useState('');
  const [policyDecision, setPolicyDecision] = useState<'allow' | 'deny' | 'bypass'>('allow');
  const [policyEmailDomain, setPolicyEmailDomain] = useState('');

  // Turnstile Widgets state
  const [widgets, setWidgets] = useState<TurnstileWidgetItem[]>([]);
  const [widgetName, setWidgetName] = useState('');
  const [widgetDomains, setWidgetDomains] = useState('');
  const [widgetMode, setWidgetMode] = useState<'managed' | 'invisible' | 'non-interactive'>('managed');
  const [confirmDeleteWidget, setConfirmDeleteWidget] = useState<TurnstileWidgetItem | null>(null);

  useEffect(() => {
    if (!selectedAccountId && connectedAccounts.length > 0) {
      setSelectedAccountId(connectedAccounts.find((a) => a.isDefault)?.id || connectedAccounts[0].id);
    }
  }, [connectedAccounts, selectedAccountId]);

  const loadZones = useCallback(async () => {
    if (!selectedAccountId) {
      setZones([]);
      setSelectedZoneId('');
      return;
    }
    try {
      const res = await apiFetch<{ zones: ZoneSummary[] }>(`/api/dns/${selectedAccountId}/zones`);
      setZones(res.zones || []);
      setSelectedZoneId((prev) =>
        prev && (res.zones || []).some((z) => z.id === prev) ? prev : res.zones?.[0]?.id || ''
      );
    } catch {
      setZones([]);
    }
  }, [selectedAccountId]);

  const loadWafAndFirewall = useCallback(async () => {
    if (!selectedAccountId || !selectedZoneId) return;
    setLoading(true);
    setError(null);
    try {
      const [wafRes, fwRes, eventsRes] = await Promise.all([
        apiFetch<{ customRuleset?: { rules?: WafRuleDraft[] } }>(
          `/api/security/${selectedAccountId}/waf/rulesets?zoneId=${encodeURIComponent(selectedZoneId)}`
        ),
        apiFetch<{ rules: FirewallRuleItem[] }>(
          `/api/security/${selectedAccountId}/firewall/zones/${selectedZoneId}/rules`
        ),
        apiFetch<{ events: SecurityEventItem[] }>(
          `/api/security/${selectedAccountId}/events/zones/${selectedZoneId}?limit=25`
        ).catch(() => ({ events: [] })),
      ]);
      setWafRulesJson(JSON.stringify(wafRes.customRuleset?.rules || [], null, 2));
      setFirewallRules(fwRes.rules || []);
      setSecurityEvents(eventsRes.events || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load WAF and firewall state');
    } finally {
      setLoading(false);
    }
  }, [selectedAccountId, selectedZoneId]);

  const loadAccess = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [cfgRes, appsRes] = await Promise.all([
        apiFetch<{
          config: {
            teamDomain: string;
            audienceTag: string;
            enabled: boolean;
            enforceAdminRoutes: boolean;
            autoProvisionUsers: boolean;
          };
        }>('/api/security/access-config'),
        selectedAccountId
          ? apiFetch<{ applications: AccessAppItem[]; identityProviders: Array<{ id: string; name: string; type?: string }> }>(
              `/api/security/${selectedAccountId}/access/apps`
            )
          : Promise.resolve({ applications: [], identityProviders: [] }),
      ]);
      setAccessTeamDomain(cfgRes.config.teamDomain || '');
      setAccessAudienceTag(cfgRes.config.audienceTag || '');
      setAccessEnabled(Boolean(cfgRes.config.enabled));
      setAccessEnforceAdmin(Boolean(cfgRes.config.enforceAdminRoutes));
      setAccessAutoProvision(Boolean(cfgRes.config.autoProvisionUsers));
      setAccessApps(appsRes.applications || []);
      setAccessIdps(appsRes.identityProviders || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load Zero Trust Access configuration');
    } finally {
      setLoading(false);
    }
  }, [selectedAccountId]);

  const loadTurnstile = useCallback(async () => {
    if (!selectedAccountId) return;
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<{ widgets: TurnstileWidgetItem[] }>(
        `/api/security/${selectedAccountId}/turnstile/widgets`
      );
      setWidgets(res.widgets || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to list Turnstile widgets');
    } finally {
      setLoading(false);
    }
  }, [selectedAccountId]);

  useEffect(() => {
    void loadZones();
  }, [loadZones]);

  useEffect(() => {
    if (activeTab === 'waf' && selectedZoneId) {
      void loadWafAndFirewall();
    } else if (activeTab === 'access') {
      void loadAccess();
    } else if (activeTab === 'turnstile' && selectedAccountId) {
      void loadTurnstile();
    }
  }, [activeTab, selectedAccountId, selectedZoneId, loadWafAndFirewall, loadAccess, loadTurnstile]);

  const handleConfirmSaveWaf = async () => {
    if (!selectedAccountId || !selectedZoneId) return;
    setWafSaving(true);
    try {
      const parsedRules = JSON.parse(wafRulesJson) as WafRuleDraft[];
      if (!Array.isArray(parsedRules)) throw new Error('WAF custom rules must be a JSON array.');
      await apiFetch(`/api/security/${selectedAccountId}/waf/zones/${selectedZoneId}/custom-rules`, {
        method: 'PUT',
        body: JSON.stringify({ confirm: true, rules: parsedRules }),
      });
      toast.success('Updated WAF custom ruleset.');
      setConfirmSaveWaf(false);
      await loadWafAndFirewall();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to update WAF ruleset');
      setConfirmSaveWaf(false);
    } finally {
      setWafSaving(false);
    }
  };

  const handleAddFirewallRule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedAccountId || !selectedZoneId || !fwValue.trim()) return;
    setLoading(true);
    try {
      await apiFetch(`/api/security/${selectedAccountId}/firewall/zones/${selectedZoneId}/rules`, {
        method: 'POST',
        body: JSON.stringify({
          mode: fwMode,
          target: fwTarget,
          value: fwValue.trim(),
          notes: fwNotes.trim() || undefined,
        }),
      });
      setFwValue('');
      setFwNotes('');
      toast.success('Added firewall access rule.');
      await loadWafAndFirewall();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to create firewall rule');
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteFirewallRule = async () => {
    if (!selectedAccountId || !selectedZoneId || !confirmDeleteFw) return;
    setLoading(true);
    try {
      await apiFetch(
        `/api/security/${selectedAccountId}/firewall/zones/${selectedZoneId}/rules/${confirmDeleteFw.id}`,
        { method: 'DELETE', body: JSON.stringify({ confirm: true }) }
      );
      toast.success('Deleted firewall rule.');
      setConfirmDeleteFw(null);
      await loadWafAndFirewall();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to delete firewall rule');
      setConfirmDeleteFw(null);
    } finally {
      setLoading(false);
    }
  };

  const handleSaveAccessConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingAccessConfig(true);
    try {
      await apiFetch('/api/security/access-config', {
        method: 'PUT',
        body: JSON.stringify({
          teamDomain: accessTeamDomain.trim(),
          audienceTag: accessAudienceTag.trim(),
          enabled: accessEnabled,
          enforceAdminRoutes: accessEnforceAdmin,
          autoProvisionUsers: accessAutoProvision,
        }),
      });
      toast.success('Saved organization Cloudflare Access policy.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save Access configuration');
    } finally {
      setSavingAccessConfig(false);
    }
  };

  const handleCreateAccessApp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedAccountId || !appName.trim() || !appDomain.trim()) return;
    setLoading(true);
    try {
      await apiFetch(`/api/security/${selectedAccountId}/access/apps`, {
        method: 'POST',
        body: JSON.stringify({
          name: appName.trim(),
          domain: appDomain.trim(),
          type: 'self_hosted',
          sessionDuration: appDuration.trim() || '24h',
        }),
      });
      setAppName('');
      setAppDomain('');
      toast.success('Created Zero Trust Access application.');
      await loadAccess();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to create Access application');
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteAccessApp = async () => {
    if (!selectedAccountId || !confirmDeleteApp) return;
    setLoading(true);
    try {
      await apiFetch(`/api/security/${selectedAccountId}/access/apps/${confirmDeleteApp.id}`, {
        method: 'DELETE',
        body: JSON.stringify({ confirm: true }),
      });
      toast.success(`Deleted Access app "${confirmDeleteApp.name}".`);
      setConfirmDeleteApp(null);
      await loadAccess();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to delete Access app');
      setConfirmDeleteApp(null);
    } finally {
      setLoading(false);
    }
  };

  const openAppPolicies = async (app: AccessAppItem) => {
    if (!selectedAccountId) return;
    setPolicyApp(app);
    try {
      const res = await apiFetch<{ policies: AccessPolicyItem[] }>(
        `/api/security/${selectedAccountId}/access/apps/${app.id}/policies`
      );
      setAppPolicies(res.policies || []);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to load Access policies');
      setAppPolicies([]);
    }
  };

  const handleCreateAppPolicy = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedAccountId || !policyApp || !policyName.trim() || !policyEmailDomain.trim()) return;
    try {
      await apiFetch(`/api/security/${selectedAccountId}/access/apps/${policyApp.id}/policies`, {
        method: 'POST',
        body: JSON.stringify({
          name: policyName.trim(),
          decision: policyDecision,
          include: [{ email_domain: { domain: policyEmailDomain.trim() } }],
        }),
      });
      setPolicyName('');
      setPolicyEmailDomain('');
      toast.success('Created Access policy.');
      await openAppPolicies(policyApp);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to create Access policy');
    }
  };

  const handleCreateTurnstile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedAccountId || !widgetName.trim() || !widgetDomains.trim()) return;
    setLoading(true);
    try {
      const domains = widgetDomains
        .split(',')
        .map((d) => d.trim())
        .filter(Boolean);
      await apiFetch(`/api/security/${selectedAccountId}/turnstile/widgets`, {
        method: 'POST',
        body: JSON.stringify({
          name: widgetName.trim(),
          domains,
          mode: widgetMode,
        }),
      });
      setWidgetName('');
      setWidgetDomains('');
      toast.success('Created Turnstile widget.');
      await loadTurnstile();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to create Turnstile widget');
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteTurnstile = async () => {
    if (!selectedAccountId || !confirmDeleteWidget) return;
    setLoading(true);
    try {
      await apiFetch(`/api/security/${selectedAccountId}/turnstile/widgets/${confirmDeleteWidget.sitekey}`, {
        method: 'DELETE',
        body: JSON.stringify({ confirm: true }),
      });
      toast.success(`Deleted Turnstile widget "${confirmDeleteWidget.name}".`);
      setConfirmDeleteWidget(null);
      await loadTurnstile();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to delete Turnstile widget');
      setConfirmDeleteWidget(null);
    } finally {
      setLoading(false);
    }
  };

  const tabs: Array<TabOption<SecurityTab>> = [
    { id: 'waf', label: 'WAF & IP Firewall', icon: ShieldAlert },
    { id: 'access', label: 'Zero Trust Access', icon: Lock, badge: accessApps.length || undefined },
    { id: 'turnstile', label: 'Turnstile Widgets', icon: KeyRound, badge: widgets.length || undefined },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Governance & Security"
        title="Cloudflare Security Center"
        description="Manage WAF custom rulesets, IP firewall rules, Zero Trust Access policies & apps, and Turnstile challenge widgets."
        actions={
          <>
            <DocHelpButton
              label="Security Guide"
              onClick={onOpenDoc ? () => onOpenDoc('cloudflare/security.md') : undefined}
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
              onClick={() => {
                if (activeTab === 'waf') void loadWafAndFirewall();
                else if (activeTab === 'access') void loadAccess();
                else void loadTurnstile();
              }}
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </Button>
          </>
        }
      />

      {!canManage && (
        <FeedbackBanner
          variant="warning"
          message="Your role has read-only visibility restrictions on Security Center management actions. Security admins or Org admins can apply changes."
        />
      )}

      {error && <FeedbackBanner variant="error" message={error} onDismiss={() => setError(null)} />}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <MetricCard variant="neutral" icon={ShieldAlert} label="Firewall Rules" value={firewallRules.length} />
        <MetricCard variant="neutral" icon={Lock} label="Zero Trust Apps" value={accessApps.length} />
        <MetricCard variant="neutral" icon={KeyRound} label="Turnstile Widgets" value={widgets.length} />
      </div>

      <Tabs variant="segmented" tabs={tabs} activeTab={activeTab} onChange={setActiveTab} ariaLabel="Cloudflare security sections" />

      {connectedAccounts.length === 0 ? (
        <Card padding="none">
          <EmptyState
            icon={Shield}
            title="No connected Cloudflare accounts"
            description="Connect a Cloudflare account to inspect WAF rulesets, Access applications, and Turnstile widgets."
          />
        </Card>
      ) : activeTab === 'waf' ? (
        <div className="space-y-6 text-xs">
          <Card padding="md" className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-zinc-950 dark:text-zinc-50">Zone WAF Custom Ruleset</h2>
                <p className="text-zinc-500 dark:text-zinc-400">
                  Edit phase <span className="font-mono">http_request_firewall_custom</span> rules for the selected zone.
                </p>
              </div>
              <Select
                compact
                aria-label="Target security zone"
                value={selectedZoneId}
                onChange={(e) => setSelectedZoneId(e.target.value)}
                className="w-auto min-w-[200px]"
              >
                {zones.length === 0 && <option value="">No zones available</option>}
                {zones.map((z) => (
                  <option key={z.id} value={z.id}>
                    {z.name}
                  </option>
                ))}
              </Select>
            </div>

            <Textarea
              rows={8}
              mono
              readOnly={!canManage || !selectedZoneId}
              aria-label="WAF custom rules JSON"
              value={wafRulesJson}
              onChange={(e) => setWafRulesJson(e.target.value)}
            />
            {canManage && selectedZoneId && (
              <div className="flex justify-end">
                <Button variant="primary" size="sm" onClick={() => setConfirmSaveWaf(true)}>
                  Apply WAF Custom Ruleset
                </Button>
              </div>
            )}
          </Card>

          <Card padding="md" className="space-y-4">
            <h2 className="text-sm font-semibold text-zinc-950 dark:text-zinc-50">IP & Country Firewall Access Rules</h2>
            {canManage && selectedZoneId && (
              <form onSubmit={handleAddFirewallRule} className="grid grid-cols-1 md:grid-cols-12 gap-2">
                <Select
                  compact
                  aria-label="Firewall action mode"
                  value={fwMode}
                  onChange={(e) => setFwMode(e.target.value as typeof fwMode)}
                  className="md:col-span-2"
                >
                  <option value="block">Block</option>
                  <option value="managed_challenge">Managed Challenge</option>
                  <option value="js_challenge">JS Challenge</option>
                  <option value="whitelist">Allowlist</option>
                </Select>
                <Select
                  compact
                  aria-label="Firewall target type"
                  value={fwTarget}
                  onChange={(e) => setFwTarget(e.target.value as typeof fwTarget)}
                  className="md:col-span-2"
                >
                  <option value="ip">IP</option>
                  <option value="ip_range">CIDR Range</option>
                  <option value="country">Country Code</option>
                  <option value="asn">ASN</option>
                </Select>
                <Input
                  type="text"
                  compact
                  mono
                  required
                  aria-label="Firewall target value"
                  value={fwValue}
                  onChange={(e) => setFwValue(e.target.value)}
                  placeholder="203.0.113.10 or US"
                  className="md:col-span-3"
                />
                <Input
                  type="text"
                  compact
                  aria-label="Firewall rule notes"
                  value={fwNotes}
                  onChange={(e) => setFwNotes(e.target.value)}
                  placeholder="Optional reason..."
                  className="md:col-span-3"
                />
                <Button type="submit" variant="secondary" size="sm" loading={loading} className="md:col-span-2">
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Rule</span>
                </Button>
              </form>
            )}

            <div className="overflow-x-auto border border-zinc-200 dark:border-zinc-800 rounded-xl">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50/80 dark:bg-zinc-950/60 text-zinc-500 dark:text-zinc-400">
                    <th className="py-2 px-3 font-medium">Mode</th>
                    <th className="py-2 px-3 font-medium">Target</th>
                    <th className="py-2 px-3 font-medium">Notes</th>
                    <th className="py-2 px-3 font-medium text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
                  {firewallRules.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="py-6 text-center text-zinc-500 dark:text-zinc-400">
                        No IP/Country firewall rules returned for this zone.
                      </td>
                    </tr>
                  ) : (
                    firewallRules.map((r) => (
                      <tr key={r.id} className="hover:bg-zinc-50/90 dark:hover:bg-zinc-800/40 transition-colors">
                        <td className="py-2 px-3 font-mono font-medium text-zinc-950 dark:text-zinc-50">{r.mode}</td>
                        <td className="py-2 px-3 font-mono text-zinc-700 dark:text-zinc-300">
                          {r.configuration?.target}: {r.configuration?.value}
                        </td>
                        <td className="py-2 px-3 text-zinc-500 dark:text-zinc-400">{r.notes || '—'}</td>
                        <td className="py-2 px-3 text-right">
                          {canManage && (
                            <Button
                              variant="ghost"
                              size="xs"
                              onClick={() => setConfirmDeleteFw(r)}
                              className="text-red-600 dark:text-red-400"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </Button>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </Card>

          <Card padding="md" className="space-y-3">
            <h2 className="text-sm font-semibold text-zinc-950 dark:text-zinc-50">
              Recent Zone Security Events ({securityEvents.length})
            </h2>
            {securityEvents.length === 0 ? (
              <div className="text-zinc-500 dark:text-zinc-400">No recent WAF/firewall events in GraphQL telemetry.</div>
            ) : (
              <div className="overflow-x-auto border border-zinc-200 dark:border-zinc-800 rounded-xl">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50/80 dark:bg-zinc-950/60 text-zinc-500 dark:text-zinc-400">
                      <th className="py-2 px-3 font-medium">Timestamp</th>
                      <th className="py-2 px-3 font-medium">Action</th>
                      <th className="py-2 px-3 font-medium">Client IP</th>
                      <th className="py-2 px-3 font-medium">Request</th>
                      <th className="py-2 px-3 font-medium">Ray ID</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
                    {securityEvents.map((ev, i) => (
                      <tr key={`${ev.rayName || 'ev'}-${i}`} className="hover:bg-zinc-50/90 dark:hover:bg-zinc-800/40 transition-colors">
                        <td className="py-2 px-3 font-mono tabular-nums text-zinc-500 dark:text-zinc-400">
                          {ev.datetime ? formatDateTime(ev.datetime) : '—'}
                        </td>
                        <td className="py-2 px-3 font-mono text-zinc-950 dark:text-zinc-50">{ev.action || '—'}</td>
                        <td className="py-2 px-3 font-mono text-zinc-700 dark:text-zinc-300">
                          {ev.clientIP || '—'} ({ev.clientCountryName || '—'})
                        </td>
                        <td className="py-2 px-3 font-mono text-zinc-600 dark:text-zinc-300 max-w-[240px] truncate">
                          {ev.clientRequestHTTPMethodName} {ev.clientRequestPath}
                        </td>
                        <td className="py-2 px-3 font-mono text-zinc-500 dark:text-zinc-400">{ev.rayName || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </div>
      ) : activeTab === 'access' ? (
        <div className="space-y-6 text-xs">
          <Card padding="md" className="space-y-4">
            <div>
              <h2 className="text-sm font-semibold text-zinc-950 dark:text-zinc-50">
                Organization Zero Trust Access SSO Configuration
              </h2>
              <p className="text-zinc-500 dark:text-zinc-400">
                Verify signed <span className="font-mono">Cf-Access-Jwt-Assertion</span> headers against your Cloudflare Access team domain and AUD tag.
              </p>
            </div>
            <form onSubmit={handleSaveAccessConfig} className="space-y-3">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <FormField id={`${baseId}-access-domain`} label="Cloudflare Access Team Domain" required>
                  <Input
                    id={`${baseId}-access-domain`}
                    type="text"
                    required
                    mono
                    readOnly={!canManage}
                    value={accessTeamDomain}
                    onChange={(e) => setAccessTeamDomain(e.target.value)}
                    placeholder="myteam.cloudflareaccess.com"
                  />
                </FormField>
                <FormField id={`${baseId}-access-aud`} label="Application Audience (AUD) Tag" required>
                  <Input
                    id={`${baseId}-access-aud`}
                    type="text"
                    required
                    mono
                    readOnly={!canManage}
                    value={accessAudienceTag}
                    onChange={(e) => setAccessAudienceTag(e.target.value)}
                    placeholder="64-char Cloudflare Access AUD hash"
                  />
                </FormField>
              </div>
              <div className="flex flex-wrap gap-4">
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={accessEnabled}
                    disabled={!canManage}
                    onChange={(e) => setAccessEnabled(e.target.checked)}
                    className="accent-orange-600"
                  />
                  <span>Enable Access SSO Login Bridge</span>
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={accessEnforceAdmin}
                    disabled={!canManage}
                    onChange={(e) => setAccessEnforceAdmin(e.target.checked)}
                    className="accent-orange-600"
                  />
                  <span>Enforce Access JWT on Admin Routes</span>
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={accessAutoProvision}
                    disabled={!canManage}
                    onChange={(e) => setAccessAutoProvision(e.target.checked)}
                    className="accent-orange-600"
                  />
                  <span>Auto-provision Verified Access Users</span>
                </label>
              </div>
              {canManage && (
                <div className="flex justify-end">
                  <Button type="submit" variant="primary" size="sm" loading={savingAccessConfig}>
                    Save Access Policy
                  </Button>
                </div>
              )}
            </form>
          </Card>

          <Card padding="md" className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-zinc-950 dark:text-zinc-50">
                Cloudflare Access Applications ({accessApps.length})
              </h2>
              <span className="text-zinc-500 dark:text-zinc-400">
                Identity Providers connected: {accessIdps.length}
              </span>
            </div>

            {canManage && (
              <form onSubmit={handleCreateAccessApp} className="grid grid-cols-1 md:grid-cols-12 gap-2">
                <Input
                  type="text"
                  compact
                  required
                  aria-label="Access application name"
                  value={appName}
                  onChange={(e) => setAppName(e.target.value)}
                  placeholder="ClareOS Control Plane"
                  className="md:col-span-4"
                />
                <Input
                  type="text"
                  compact
                  mono
                  required
                  aria-label="Access application domain"
                  value={appDomain}
                  onChange={(e) => setAppDomain(e.target.value)}
                  placeholder="control.example.com"
                  className="md:col-span-5"
                />
                <Input
                  type="text"
                  compact
                  mono
                  aria-label="Session duration"
                  value={appDuration}
                  onChange={(e) => setAppDuration(e.target.value)}
                  placeholder="24h"
                  className="md:col-span-1"
                />
                <Button type="submit" variant="secondary" size="sm" loading={loading} className="md:col-span-2">
                  Create App
                </Button>
              </form>
            )}

            <div className="overflow-x-auto border border-zinc-200 dark:border-zinc-800 rounded-xl">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50/80 dark:bg-zinc-950/60 text-zinc-500 dark:text-zinc-400">
                    <th className="py-2 px-3 font-medium">Name</th>
                    <th className="py-2 px-3 font-medium">Domain</th>
                    <th className="py-2 px-3 font-medium">Session</th>
                    <th className="py-2 px-3 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
                  {accessApps.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="py-6 text-center text-zinc-500 dark:text-zinc-400">
                        No Cloudflare Access applications found.
                      </td>
                    </tr>
                  ) : (
                    accessApps.map((app) => (
                      <tr key={app.id} className="hover:bg-zinc-50/90 dark:hover:bg-zinc-800/40 transition-colors">
                        <td className="py-2 px-3 font-medium text-zinc-950 dark:text-zinc-50">{app.name}</td>
                        <td className="py-2 px-3 font-mono text-zinc-600 dark:text-zinc-300">{app.domain}</td>
                        <td className="py-2 px-3 font-mono text-zinc-500 dark:text-zinc-400">
                          {app.session_duration || '24h'}
                        </td>
                        <td className="py-2 px-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <Button variant="outline" size="xs" onClick={() => openAppPolicies(app)}>
                              Policies
                            </Button>
                            {canManage && (
                              <Button
                                variant="ghost"
                                size="xs"
                                onClick={() => setConfirmDeleteApp(app)}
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
        </div>
      ) : (
        <Card padding="md" className="space-y-4 text-xs">
          <div>
            <h2 className="text-sm font-semibold text-zinc-950 dark:text-zinc-50">Cloudflare Turnstile Widgets</h2>
            <p className="text-zinc-500 dark:text-zinc-400">
              Create and manage bot-protection Turnstile sitekeys across your allowed domains.
            </p>
          </div>

          {canManage && (
            <form onSubmit={handleCreateTurnstile} className="grid grid-cols-1 md:grid-cols-12 gap-2">
              <Input
                type="text"
                compact
                required
                aria-label="Turnstile widget name"
                value={widgetName}
                onChange={(e) => setWidgetName(e.target.value)}
                placeholder="ClareOS Login Protection"
                className="md:col-span-3"
              />
              <Input
                type="text"
                compact
                mono
                required
                aria-label="Turnstile allowed domains"
                value={widgetDomains}
                onChange={(e) => setWidgetDomains(e.target.value)}
                placeholder="clareos.example.com, localhost"
                className="md:col-span-5"
              />
              <Select
                compact
                aria-label="Turnstile widget mode"
                value={widgetMode}
                onChange={(e) => setWidgetMode(e.target.value as typeof widgetMode)}
                className="md:col-span-2"
              >
                <option value="managed">Managed</option>
                <option value="invisible">Invisible</option>
                <option value="non-interactive">Non-Interactive</option>
              </Select>
              <Button type="submit" variant="primary" size="sm" loading={loading} className="md:col-span-2">
                Create Widget
              </Button>
            </form>
          )}

          <div className="overflow-x-auto border border-zinc-200 dark:border-zinc-800 rounded-xl">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50/80 dark:bg-zinc-950/60 text-zinc-500 dark:text-zinc-400">
                  <th className="py-2 px-3 font-medium">Name</th>
                  <th className="py-2 px-3 font-medium">Sitekey</th>
                  <th className="py-2 px-3 font-medium">Mode</th>
                  <th className="py-2 px-3 font-medium">Domains</th>
                  <th className="py-2 px-3 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
                {widgets.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-6 text-center text-zinc-500 dark:text-zinc-400">
                      No Turnstile widgets configured on this account.
                    </td>
                  </tr>
                ) : (
                  widgets.map((w) => (
                    <tr key={w.sitekey} className="hover:bg-zinc-50/90 dark:hover:bg-zinc-800/40 transition-colors">
                      <td className="py-2 px-3 font-medium text-zinc-950 dark:text-zinc-50">{w.name}</td>
                      <td className="py-2 px-3 font-mono text-zinc-600 dark:text-zinc-300">
                        <div className="inline-flex items-center gap-1.5">
                          <span>{w.sitekey}</span>
                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard?.writeText(w.sitekey);
                              toast.info('Copied Turnstile sitekey.');
                            }}
                            aria-label={`Copy sitekey for ${w.name}`}
                            className="p-1 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
                          >
                            <Copy className="w-3 h-3" />
                          </button>
                        </div>
                      </td>
                      <td className="py-2 px-3 font-mono">{w.mode}</td>
                      <td className="py-2 px-3 font-mono text-zinc-500 dark:text-zinc-400">
                        {(w.domains || []).join(', ')}
                      </td>
                      <td className="py-2 px-3 text-right">
                        {canManage && (
                          <Button
                            variant="ghost"
                            size="xs"
                            onClick={() => setConfirmDeleteWidget(w)}
                            className="text-red-600 dark:text-red-400"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </Button>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Access Policies Modal */}
      <ModalDialog
        open={policyApp !== null}
        onClose={() => setPolicyApp(null)}
        title={policyApp ? `Access Policies — ${policyApp.name}` : 'Access Policies'}
        subtitle={policyApp?.domain}
        maxWidthClass="max-w-xl"
      >
        {policyApp && (
          <div className="space-y-4 text-xs">
            <div className="divide-y divide-zinc-100 dark:divide-zinc-800/80 border border-zinc-200 dark:border-zinc-800 rounded-xl">
              {appPolicies.length === 0 ? (
                <div className="p-4 text-zinc-500 dark:text-zinc-400">No policies attached to this application yet.</div>
              ) : (
                appPolicies.map((p) => (
                  <div key={p.id} className="px-3 py-2 flex items-center justify-between">
                    <span className="font-medium text-zinc-950 dark:text-zinc-50">{p.name}</span>
                    <StatusIndicator status={p.decision} />
                  </div>
                ))
              )}
            </div>
            {canManage && (
              <form onSubmit={handleCreateAppPolicy} className="space-y-3 border-t border-zinc-200 dark:border-zinc-800 pt-3">
                <div className="font-semibold text-zinc-950 dark:text-zinc-50">Add Email-Domain Policy</div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <Input
                    type="text"
                    required
                    compact
                    value={policyName}
                    onChange={(e) => setPolicyName(e.target.value)}
                    placeholder="Allow Staff"
                  />
                  <Select
                    compact
                    value={policyDecision}
                    onChange={(e) => setPolicyDecision(e.target.value as typeof policyDecision)}
                  >
                    <option value="allow">Allow</option>
                    <option value="deny">Deny</option>
                    <option value="bypass">Bypass</option>
                  </Select>
                  <Input
                    type="text"
                    required
                    compact
                    mono
                    value={policyEmailDomain}
                    onChange={(e) => setPolicyEmailDomain(e.target.value)}
                    placeholder="company.com"
                  />
                </div>
                <div className="flex justify-end">
                  <Button type="submit" variant="primary" size="sm">
                    Add Policy
                  </Button>
                </div>
              </form>
            )}
          </div>
        )}
      </ModalDialog>

      <ConfirmDialog
        open={confirmSaveWaf}
        onClose={() => !wafSaving && setConfirmSaveWaf(false)}
        onConfirm={handleConfirmSaveWaf}
        busy={wafSaving}
        variant="warning"
        title="Apply WAF Custom Ruleset"
        message="This overwrites the http_request_firewall_custom ruleset on Cloudflare for the selected zone."
        confirmLabel="Apply WAF Rules"
      />

      <ConfirmDialog
        open={confirmDeleteFw !== null}
        onClose={() => !loading && setConfirmDeleteFw(null)}
        onConfirm={handleDeleteFirewallRule}
        busy={loading}
        variant="danger"
        title="Delete Firewall Access Rule"
        message="This removes the IP/country firewall rule from the selected Cloudflare zone."
        detail={confirmDeleteFw ? `${confirmDeleteFw.mode}: ${confirmDeleteFw.configuration?.value}` : undefined}
        confirmLabel="Delete Rule"
      />

      <ConfirmDialog
        open={confirmDeleteApp !== null}
        onClose={() => !loading && setConfirmDeleteApp(null)}
        onConfirm={handleDeleteAccessApp}
        busy={loading}
        variant="danger"
        title="Delete Cloudflare Access Application"
        message="Users will no longer authenticate through this Access application."
        detail={confirmDeleteApp?.name}
        confirmLabel="Delete Application"
      />

      <ConfirmDialog
        open={confirmDeleteWidget !== null}
        onClose={() => !loading && setConfirmDeleteWidget(null)}
        onConfirm={handleDeleteTurnstile}
        busy={loading}
        variant="danger"
        title="Delete Turnstile Widget"
        message="Sites using this Turnstile sitekey will stop passing bot verification checks."
        detail={confirmDeleteWidget?.name}
        confirmLabel="Delete Widget"
      />
    </div>
  );
}
