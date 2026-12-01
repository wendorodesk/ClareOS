import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Globe,
  Layers,
  Server,
  ShieldCheck,
} from 'lucide-react';
import { apiFetch } from '../../lib/api';
import type {
  CloudflareAccount,
  DomainConnectionPlan,
  DomainDiagnosticsReport,
  DomainOverviewItem,
  WorkerProject,
} from '../../types/api';
import { StatusIndicator } from '../StatusIndicator';
import { Button } from '../ui/Button';
import { FeedbackBanner } from '../ui/FeedbackBanner';
import { FormField, Input, Select, Switch } from '../ui/FormControls';
import { ModalDialog } from '../ui/ModalDialog';
import { useToast } from '../ui/ToastProvider';

interface DomainConnectionWizardModalProps {
  open: boolean;
  onClose: () => void;
  accounts: CloudflareAccount[];
  domains: DomainOverviewItem[];
  projects: WorkerProject[];
  initialAccountId?: string;
  initialZoneId?: string;
  onCompleted: (zoneId?: string, accountId?: string) => Promise<void>;
}

export function DomainConnectionWizardModal({
  open,
  onClose,
  accounts,
  domains,
  projects,
  initialAccountId,
  initialZoneId,
  onCompleted,
}: DomainConnectionWizardModalProps) {
  const toast = useToast();
  const connectedAccounts = accounts.filter((a) => a.status === 'connected');

  const [step, setStep] = useState<1 | 2 | 3 | 4 | 5 | 6>(1);
  const [accountId, setAccountId] = useState(initialAccountId || connectedAccounts[0]?.id || '');
  const [zoneMode, setZoneMode] = useState<'existing' | 'new'>(domains.length > 0 ? 'existing' : 'new');
  const [zoneId, setZoneId] = useState(initialZoneId || '');
  const [newDomainName, setNewDomainName] = useState('');
  const [hostname, setHostname] = useState('@');

  const [destinationType, setDestinationType] = useState<'clareos_app' | 'external_origin' | 'dns_only'>('clareos_app');
  const [selectedProjectId, setSelectedProjectId] = useState(projects[0]?.id || '');
  const [manualScriptName, setManualScriptName] = useState('');
  const [originType, setOriginType] = useState<'A' | 'AAAA' | 'CNAME'>('A');
  const [originTarget, setOriginTarget] = useState('');
  const [proxied, setProxied] = useState(true);

  const [planning, setPlanning] = useState(false);
  const [plan, setPlan] = useState<DomainConnectionPlan | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [allowOverwrite, setAllowOverwrite] = useState(false);
  const [applying, setApplying] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [applyResult, setApplyResult] = useState<{
    zoneId: string;
    zoneName: string;
    hostname: string;
    verification: DomainDiagnosticsReport | null;
  } | null>(null);

  useEffect(() => {
    if (!open) return;
    setStep(1);
    const defaultAcct = initialAccountId || connectedAccounts[0]?.id || '';
    setAccountId(defaultAcct);
    const acctDomains = domains.filter((d) => d.accountId === defaultAcct);
    if (initialZoneId) {
      setZoneMode('existing');
      setZoneId(initialZoneId);
    } else if (acctDomains.length > 0) {
      setZoneMode('existing');
      setZoneId(acctDomains[0].zoneId);
    } else {
      setZoneMode('new');
      setZoneId('');
    }
    setHostname('@');
    setPlan(null);
    setConfirmed(false);
    setAllowOverwrite(false);
    setApplyResult(null);
    setErrorMsg(null);
  }, [open, initialAccountId, initialZoneId]);

  const accountZones = domains.filter((d) => d.accountId === accountId);

  const buildWizardPayload = () => ({
    accountId,
    ...(zoneMode === 'existing' ? { zoneId } : { newDomainName: newDomainName.trim() }),
    hostname: hostname.trim() || '@',
    destinationType,
    ...(destinationType === 'clareos_app'
      ? {
          projectId: selectedProjectId || undefined,
          targetScriptName: !selectedProjectId ? manualScriptName.trim() || undefined : undefined,
          proxied,
        }
      : destinationType === 'external_origin'
        ? {
            originType,
            originTarget: originTarget.trim(),
            proxied,
          }
        : {}),
  });

  const handleReviewPlan = async () => {
    setPlanning(true);
    setErrorMsg(null);
    setPlan(null);
    setConfirmed(false);
    setAllowOverwrite(false);
    try {
      const res = await apiFetch<{ plan: DomainConnectionPlan }>('/api/domains/wizard/plan', {
        method: 'POST',
        body: JSON.stringify(buildWizardPayload()),
      });
      setPlan(res.plan);
      setStep(4);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not prepare domain connection plan');
    } finally {
      setPlanning(false);
    }
  };

  const handleApplyConnection = async () => {
    if (!confirmed || !plan) return;
    setApplying(true);
    setErrorMsg(null);
    try {
      const replaceExistingRecordIds = allowOverwrite
        ? plan.conflicts.map((c) => c.existingRecordId).filter((id): id is string => Boolean(id))
        : undefined;

      const res = await apiFetch<{
        applied: boolean;
        zoneId: string;
        zoneName: string;
        hostname: string;
        verification: DomainDiagnosticsReport | null;
      }>('/api/domains/wizard/apply', {
        method: 'POST',
        body: JSON.stringify({
          ...buildWizardPayload(),
          confirm: true,
          allowOverwrite,
          replaceExistingRecordIds,
        }),
      });
      setApplyResult({
        zoneId: res.zoneId,
        zoneName: res.zoneName,
        hostname: res.hostname,
        verification: res.verification,
      });
      setStep(6);
      toast.success(`Domain setup applied for ${res.hostname}.`);
      await onCompleted(res.zoneId, accountId);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to apply domain changes');
    } finally {
      setApplying(false);
    }
  };

  return (
    <ModalDialog
      open={open}
      onClose={() => !applying && onClose()}
      title="Connect a Domain"
      subtitle={`Step ${step} of 6 — Guided Cloudflare domain & website setup`}
      maxWidthClass="max-w-2xl"
    >
      <div className="space-y-5 text-xs">
        <div className="flex items-center gap-1.5" aria-label="Wizard progress">
          {[1, 2, 3, 4, 5, 6].map((idx) => (
            <div
              key={idx}
              className={`h-1.5 flex-1 rounded-full transition-colors ${
                idx <= step ? 'bg-orange-600 dark:bg-orange-500' : 'bg-zinc-200 dark:bg-zinc-800'
              }`}
            />
          ))}
        </div>

        {errorMsg && <FeedbackBanner variant="error" message={errorMsg} onDismiss={() => setErrorMsg(null)} />}

        {step === 1 && (
          <div className="space-y-4">
            <h3 className="text-sm font-semibold text-zinc-950 dark:text-zinc-50">
              1. Select Cloudflare Account
            </h3>
            <p className="text-zinc-500 dark:text-zinc-400 leading-relaxed">
              Choose which connected Cloudflare account manages (or will manage) this domain’s DNS zone.
            </p>
            <FormField label="Connected Cloudflare Account" required>
              <Select
                value={accountId}
                onChange={(e) => {
                  const next = e.target.value;
                  setAccountId(next);
                  const nextZones = domains.filter((d) => d.accountId === next);
                  if (nextZones.length > 0) {
                    setZoneMode('existing');
                    setZoneId(nextZones[0].zoneId);
                  } else {
                    setZoneMode('new');
                    setZoneId('');
                  }
                }}
              >
                {connectedAccounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.alias || a.accountName} ({a.cfAccountId.slice(0, 8)}…)
                  </option>
                ))}
              </Select>
            </FormField>
            <div className="flex justify-end pt-2">
              <Button variant="primary" size="sm" disabled={!accountId} onClick={() => setStep(2)}>
                <span>Continue</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Button>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-4">
            <h3 className="text-sm font-semibold text-zinc-950 dark:text-zinc-50">
              2. Select Domain or Add New Zone
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setZoneMode('existing')}
                className={`p-3.5 rounded-xl border text-left transition-colors ${
                  zoneMode === 'existing'
                    ? 'border-orange-500 bg-orange-50/40 dark:bg-orange-500/10'
                    : 'border-zinc-200 dark:border-zinc-800 hover:border-zinc-300'
                }`}
              >
                <p className="font-semibold text-zinc-950 dark:text-zinc-50">Existing Cloudflare Domain</p>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                  Use a zone already added to this Cloudflare account ({accountZones.length} found).
                </p>
              </button>
              <button
                type="button"
                onClick={() => setZoneMode('new')}
                className={`p-3.5 rounded-xl border text-left transition-colors ${
                  zoneMode === 'new'
                    ? 'border-orange-500 bg-orange-50/40 dark:bg-orange-500/10'
                    : 'border-zinc-200 dark:border-zinc-800 hover:border-zinc-300'
                }`}
              >
                <p className="font-semibold text-zinc-950 dark:text-zinc-50">Add New Domain Zone</p>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                  Create a new Cloudflare DNS zone for a domain you own at a registrar.
                </p>
              </button>
            </div>

            {zoneMode === 'existing' ? (
              <FormField label="Cloudflare Domain Zone" required>
                <Select value={zoneId} onChange={(e) => setZoneId(e.target.value)}>
                  <option value="">Select a domain…</option>
                  {accountZones.map((d) => (
                    <option key={d.zoneId} value={d.zoneId}>
                      {d.domainName} ({d.zoneStatus})
                    </option>
                  ))}
                </Select>
              </FormField>
            ) : (
              <FormField
                label="Root Domain Name"
                required
                hint="ClareOS creates a Cloudflare DNS zone; you keep ownership and billing at your domain registrar."
              >
                <Input
                  mono
                  value={newDomainName}
                  onChange={(e) => setNewDomainName(e.target.value)}
                  placeholder="example.com"
                />
              </FormField>
            )}

            <div className="flex justify-between pt-2">
              <Button variant="ghost" size="sm" onClick={() => setStep(1)}>
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back</span>
              </Button>
              <Button
                variant="primary"
                size="sm"
                disabled={zoneMode === 'existing' ? !zoneId : !newDomainName.trim()}
                onClick={() => setStep(3)}
              >
                <span>Continue</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Button>
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-4">
            <h3 className="text-sm font-semibold text-zinc-950 dark:text-zinc-50">
              3. Hostname & Website Destination
            </h3>

            <FormField
              label="Hostname or Subdomain"
              required
              hint="Use @ for the root domain (example.com) or enter a subdomain such as app or www."
            >
              <Input
                mono
                value={hostname}
                onChange={(e) => setHostname(e.target.value)}
                placeholder="@ or app"
              />
            </FormField>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <button
                type="button"
                onClick={() => setDestinationType('clareos_app')}
                className={`p-3 rounded-xl border text-left transition-colors ${
                  destinationType === 'clareos_app'
                    ? 'border-orange-500 bg-orange-50/40 dark:bg-orange-500/10'
                    : 'border-zinc-200 dark:border-zinc-800'
                }`}
              >
                <Layers className="w-4 h-4 text-orange-600 dark:text-orange-400 mb-1.5" />
                <p className="font-semibold text-zinc-950 dark:text-zinc-50">ClareOS Application</p>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                  Attach a Cloudflare Worker or project cleanly.
                </p>
              </button>
              <button
                type="button"
                onClick={() => setDestinationType('external_origin')}
                className={`p-3 rounded-xl border text-left transition-colors ${
                  destinationType === 'external_origin'
                    ? 'border-orange-500 bg-orange-50/40 dark:bg-orange-500/10'
                    : 'border-zinc-200 dark:border-zinc-800'
                }`}
              >
                <Server className="w-4 h-4 text-zinc-600 dark:text-zinc-300 mb-1.5" />
                <p className="font-semibold text-zinc-950 dark:text-zinc-50">External Website / Origin</p>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                  Point to a public server IP or CNAME host.
                </p>
              </button>
              <button
                type="button"
                onClick={() => setDestinationType('dns_only')}
                className={`p-3 rounded-xl border text-left transition-colors ${
                  destinationType === 'dns_only'
                    ? 'border-orange-500 bg-orange-50/40 dark:bg-orange-500/10'
                    : 'border-zinc-200 dark:border-zinc-800'
                }`}
              >
                <Globe className="w-4 h-4 text-zinc-600 dark:text-zinc-300 mb-1.5" />
                <p className="font-semibold text-zinc-950 dark:text-zinc-50">DNS Management Only</p>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                  Just manage DNS records without routing traffic yet.
                </p>
              </button>
            </div>

            {destinationType === 'clareos_app' && (
              <div className="space-y-3 p-3.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/60 dark:bg-zinc-950/50">
                {projects.length > 0 ? (
                  <FormField label="Select ClareOS Project">
                    <Select
                      value={selectedProjectId}
                      onChange={(e) => setSelectedProjectId(e.target.value)}
                    >
                      <option value="">Or specify deployed Worker script manually…</option>
                      {projects.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} ({p.slug})
                        </option>
                      ))}
                    </Select>
                  </FormField>
                ) : null}
                {(!selectedProjectId || projects.length === 0) && (
                  <FormField label="Deployed Cloudflare Worker Script Name" required>
                    <Input
                      mono
                      value={manualScriptName}
                      onChange={(e) => setManualScriptName(e.target.value)}
                      placeholder="my-worker-app"
                    />
                  </FormField>
                )}
                <Switch
                  checked={proxied}
                  onChange={setProxied}
                  label="Proxy through Cloudflare"
                  description="Recommended so Cloudflare manages edge TLS, caching, and custom domain routing."
                />
              </div>
            )}

            {destinationType === 'external_origin' && (
              <div className="space-y-3 p-3.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/60 dark:bg-zinc-950/50">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <FormField label="Destination Record Type" required>
                    <Select
                      value={originType}
                      onChange={(e) => setOriginType(e.target.value as 'A' | 'AAAA' | 'CNAME')}
                    >
                      <option value="A">A (Public IPv4)</option>
                      <option value="AAAA">AAAA (Public IPv6)</option>
                      <option value="CNAME">CNAME (Hostname)</option>
                    </Select>
                  </FormField>
                  <FormField
                    className="sm:col-span-2"
                    label="Public Origin Destination"
                    required
                    hint="Private IPs, localhost, metadata IPs, and placeholder IPs like 192.0.2.1 are blocked."
                  >
                    <Input
                      mono
                      value={originTarget}
                      onChange={(e) => setOriginTarget(e.target.value)}
                      placeholder={
                        originType === 'A'
                          ? '93.184.216.34'
                          : originType === 'AAAA'
                            ? '2606:2800:220:1:248:1893:25c8:1946'
                            : 'origin.example.net'
                      }
                    />
                  </FormField>
                </div>
                <Switch
                  checked={proxied}
                  onChange={setProxied}
                  label="Proxy traffic through Cloudflare"
                  description="Routes visitors via Cloudflare CDN & SSL before reaching your origin."
                />
              </div>
            )}

            <div className="flex justify-between pt-2">
              <Button variant="ghost" size="sm" onClick={() => setStep(2)}>
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back</span>
              </Button>
              <Button variant="primary" size="sm" loading={planning} onClick={handleReviewPlan}>
                <span>Review Proposed Changes</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Button>
            </div>
          </div>
        )}

        {step === 4 && plan && (
          <div className="space-y-4">
            <h3 className="text-sm font-semibold text-zinc-950 dark:text-zinc-50">
              4. Review Proposed DNS & Routing Changes
            </h3>

            <div className="p-3.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950/60 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono font-semibold text-zinc-950 dark:text-zinc-50">{plan.hostname}</span>
                <span className="text-zinc-500 dark:text-zinc-400">{plan.destinationSummary}</span>
              </div>
              <ul className="space-y-1.5 pt-2 border-t border-zinc-200/80 dark:border-zinc-800">
                {plan.proposedChanges.map((chg) => (
                  <li key={chg.step} className="flex items-start gap-2 text-zinc-700 dark:text-zinc-300">
                    <span className="font-mono text-[11px] font-semibold text-orange-600 dark:text-orange-400 shrink-0">
                      {chg.step}.
                    </span>
                    <span>{chg.summary}</span>
                  </li>
                ))}
              </ul>
            </div>

            {plan.warnings.length > 0 && (
              <div className="space-y-2">
                {plan.warnings.map((w, idx) => (
                  <FeedbackBanner key={idx} variant="warning" message={w} />
                ))}
              </div>
            )}

            {plan.conflicts.length > 0 && (
              <div className="p-3.5 rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/35 space-y-2">
                <div className="flex items-center gap-2 font-semibold text-amber-900 dark:text-amber-200">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>Existing Records / Mappings Found ({plan.conflicts.length})</span>
                </div>
                <ul className="list-disc pl-5 space-y-1 text-amber-800 dark:text-amber-300">
                  {plan.conflicts.map((c, idx) => (
                    <li key={idx}>{c.message}</li>
                  ))}
                </ul>
                <label className="flex items-start gap-2 pt-2 border-t border-amber-200/80 dark:border-amber-900 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={allowOverwrite}
                    onChange={(e) => setAllowOverwrite(e.target.checked)}
                    className="mt-0.5 rounded border-amber-400"
                  />
                  <span className="text-[11px] text-amber-900 dark:text-amber-200 font-medium">
                    Explicitly replace these conflicting DNS records/mappings (ClareOS will never silently overwrite without your confirmation).
                  </span>
                </label>
              </div>
            )}

            <div className="flex justify-between pt-2">
              <Button variant="ghost" size="sm" onClick={() => setStep(3)}>
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back</span>
              </Button>
              <Button
                variant="primary"
                size="sm"
                disabled={!plan.canApply || (plan.conflicts.length > 0 && !allowOverwrite)}
                onClick={() => setStep(5)}
              >
                <span>Proceed to Confirmation</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Button>
            </div>
          </div>
        )}

        {step === 5 && plan && (
          <div className="space-y-4">
            <h3 className="text-sm font-semibold text-zinc-950 dark:text-zinc-50">
              5. Confirm Changes
            </h3>
            <p className="text-zinc-600 dark:text-zinc-300 leading-relaxed">
              Review once more before ClareOS applies {plan.proposedChanges.length} change(s) to{' '}
              <span className="font-mono font-semibold">{plan.zone.name}</span> on account{' '}
              <span className="font-semibold">{plan.account.accountName}</span>.
            </p>
            <label className="flex items-start gap-2.5 p-3.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950/50 cursor-pointer">
              <input
                type="checkbox"
                checked={confirmed}
                onChange={(e) => setConfirmed(e.target.checked)}
                className="mt-0.5 rounded border-zinc-400"
              />
              <span className="text-xs text-zinc-800 dark:text-zinc-200">
                I confirm applying these DNS and domain routing changes in Cloudflare.
              </span>
            </label>

            <div className="flex justify-between pt-2">
              <Button variant="ghost" size="sm" onClick={() => setStep(4)} disabled={applying}>
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back</span>
              </Button>
              <Button
                variant="primary"
                size="sm"
                disabled={!confirmed}
                loading={applying}
                onClick={handleApplyConnection}
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Apply & Verify</span>
              </Button>
            </div>
          </div>
        )}

        {step === 6 && applyResult && (
          <div className="space-y-4">
            <div className="flex items-center gap-2.5 text-emerald-700 dark:text-emerald-300">
              <CheckCircle2 className="w-5 h-5 shrink-0" />
              <h3 className="text-sm font-semibold">Domain Configuration Applied</h3>
            </div>
            <p className="text-zinc-600 dark:text-zinc-300">
              Changes for <span className="font-mono font-semibold">{applyResult.hostname}</span> were saved to Cloudflare.
            </p>

            {applyResult.verification && (
              <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 divide-y divide-zinc-100 dark:divide-zinc-800">
                {applyResult.verification.checks.map((chk) => (
                  <div key={chk.key} className="px-3.5 py-2.5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-medium text-zinc-900 dark:text-zinc-100">{chk.label}</p>
                      <p className="text-[11px] text-zinc-500 dark:text-zinc-400">{chk.summary}</p>
                    </div>
                    <StatusIndicator status={chk.status} compact />
                  </div>
                ))}
              </div>
            )}

            <div className="flex justify-end pt-2">
              <Button variant="primary" size="sm" onClick={onClose}>
                Done
              </Button>
            </div>
          </div>
        )}
      </div>
    </ModalDialog>
  );
}
