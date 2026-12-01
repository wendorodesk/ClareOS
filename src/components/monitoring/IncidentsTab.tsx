import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Info,
  MessageSquarePlus,
  RefreshCw,
  ShieldAlert,
  Stethoscope,
} from 'lucide-react';
import { apiFetch, formatDateTime, formatRelativeTime } from '../../lib/api';
import type {
  IncidentSeverity,
  IncidentStatus,
  MonitoringIncidentEventRecord,
  MonitoringIncidentRecord,
} from '../../types/api';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { EmptyState } from '../ui/EmptyState';
import { FeedbackBanner } from '../ui/FeedbackBanner';
import { Input, Select } from '../ui/FormControls';
import { TableSkeleton } from '../ui/Skeleton';
import { useToast } from '../ui/ToastProvider';

interface IncidentsTabProps {
  canWrite: boolean;
  onOpenDiagnoseIncident: (incidentId: string) => void;
}

function renderNotificationSummary(notificationStatus: Record<string, unknown>): string {
  const webhooks = (notificationStatus?.webhooks || {}) as {
    attempted?: number;
    delivered?: number;
    failed?: number;
  };
  const email = (notificationStatus?.email || {}) as {
    status?: string;
    recipient?: string | null;
    errorMessage?: string | null;
  };
  const parts: string[] = [];
  if (typeof webhooks.attempted === 'number') {
    if (webhooks.attempted === 0) {
      parts.push('Webhooks: none configured');
    } else {
      parts.push(`Webhooks: ${webhooks.delivered ?? 0}/${webhooks.attempted} delivered`);
    }
  }
  if (email.status) {
    if (email.status === 'sent') {
      parts.push(`Email: sent to ${email.recipient || 'recipient'}`);
    } else if (email.status === 'failed') {
      parts.push(`Email delivery failed${email.errorMessage ? ` (${email.errorMessage})` : ''}`);
    } else if (email.status === 'not_configured') {
      parts.push('Email: provider not configured');
    } else {
      parts.push(`Email: ${email.status}`);
    }
  }
  return parts.length > 0 ? parts.join(' · ') : 'No external notification channels invoked';
}

export function IncidentsTab({ canWrite, onOpenDiagnoseIncident }: IncidentsTabProps) {
  const toast = useToast();
  const [incidents, setIncidents] = useState<MonitoringIncidentRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | IncidentStatus>('all');
  const [severityFilter, setSeverityFilter] = useState<'all' | IncidentSeverity>('all');

  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [eventsByIncident, setEventsByIncident] = useState<Record<string, MonitoringIncidentEventRecord[]>>({});
  const [noteInput, setNoteInput] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadIncidents = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      params.set('status', statusFilter);
      params.set('severity', severityFilter);
      const res = await apiFetch<{ incidents: MonitoringIncidentRecord[] }>(
        `/api/monitoring/incidents?${params.toString()}`
      );
      setIncidents(res.incidents || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load incidents.');
    } finally {
      setLoading(false);
    }
  }, [statusFilter, severityFilter]);

  useEffect(() => {
    loadIncidents().catch(() => undefined);
  }, [loadIncidents]);

  const loadTimeline = async (incidentId: string) => {
    try {
      const res = await apiFetch<{ incident: MonitoringIncidentRecord; events: MonitoringIncidentEventRecord[] }>(
        `/api/monitoring/incidents/${encodeURIComponent(incidentId)}`
      );
      setEventsByIncident((prev) => ({ ...prev, [incidentId]: res.events || [] }));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to load incident timeline.');
    }
  };

  const handleToggleExpand = async (incidentId: string) => {
    if (expandedId === incidentId) {
      setExpandedId(null);
      return;
    }
    setExpandedId(incidentId);
    await loadTimeline(incidentId);
  };

  const handleTransition = async (incidentId: string, status: IncidentStatus) => {
    setBusyId(incidentId);
    try {
      await apiFetch(`/api/monitoring/incidents/${encodeURIComponent(incidentId)}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      toast.success(`Incident marked ${status}.`);
      await loadIncidents();
      if (expandedId === incidentId) {
        await loadTimeline(incidentId);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to update incident status.');
    } finally {
      setBusyId(null);
    }
  };

  const handleAddNote = async (e: React.FormEvent, incidentId: string) => {
    e.preventDefault();
    if (!noteInput.trim()) return;
    setBusyId(incidentId);
    try {
      await apiFetch(`/api/monitoring/incidents/${encodeURIComponent(incidentId)}/notes`, {
        method: 'POST',
        body: JSON.stringify({ note: noteInput.trim() }),
      });
      setNoteInput('');
      toast.success('Incident note added.');
      await loadTimeline(incidentId);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to add note.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-5 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-zinc-950 dark:text-zinc-50 flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-orange-600 dark:text-orange-400" aria-hidden="true" />
            <span>Incidents &amp; Automated Recovery</span>
          </h3>
          <p className="text-zinc-500 dark:text-zinc-400 mt-0.5">
            Deduplicated outage and degradation incidents opened after threshold failures, with auto-recovery and operator workflow.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Select
            compact
            aria-label="Filter incidents by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | 'active' | IncidentStatus)}
          >
            <option value="all">All statuses</option>
            <option value="active">Active only</option>
            <option value="open">Open</option>
            <option value="acknowledged">Acknowledged</option>
            <option value="investigating">Investigating</option>
            <option value="resolved">Resolved</option>
          </Select>

          <Select
            compact
            aria-label="Filter incidents by severity"
            value={severityFilter}
            onChange={(e) => setSeverityFilter(e.target.value as 'all' | IncidentSeverity)}
          >
            <option value="all">All severities</option>
            <option value="critical">Critical</option>
            <option value="warning">Warning</option>
            <option value="info">Info</option>
          </Select>

          <Button variant="outline" size="xs" onClick={loadIncidents} disabled={loading}>
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>Refresh</span>
          </Button>
        </div>
      </div>

      {error && <FeedbackBanner variant="error" message={error} onDismiss={() => setError(null)} />}

      {loading && incidents.length === 0 ? (
        <TableSkeleton rows={4} columns={4} />
      ) : incidents.length === 0 ? (
        <EmptyState
          icon={CheckCircle2}
          title="No incidents matching filter"
          description="Health monitor threshold breaches open deduplicated incidents here and resolve automatically once recovery checks succeed."
        />
      ) : (
        <div className="space-y-3">
          {incidents.map((inc) => {
            const isExpanded = expandedId === inc.id;
            const events = eventsByIncident[inc.id] || [];
            return (
              <Card key={inc.id} padding="md">
                <div className="space-y-3">
                  <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        {inc.severity === 'critical' ? (
                          <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" aria-hidden="true" />
                        ) : inc.severity === 'warning' ? (
                          <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" aria-hidden="true" />
                        ) : (
                          <Info className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0" aria-hidden="true" />
                        )}
                        <span className="text-sm font-semibold text-zinc-950 dark:text-zinc-50">
                          {inc.title}
                        </span>
                        <span
                          className={`font-mono text-[11px] uppercase px-2 py-0.5 rounded ${
                            inc.status === 'resolved'
                              ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                              : inc.status === 'open'
                                ? 'bg-rose-500/10 text-rose-700 dark:text-rose-300'
                                : 'bg-amber-500/10 text-amber-700 dark:text-amber-300'
                          }`}
                        >
                          {inc.status}
                        </span>
                        {inc.projectName && (
                          <span className="text-zinc-500 dark:text-zinc-400">· {inc.projectName}</span>
                        )}
                      </div>

                      <p className="text-zinc-600 dark:text-zinc-300">{inc.summary}</p>

                      <div className="text-[11px] text-zinc-500 dark:text-zinc-400 flex flex-wrap gap-x-3 gap-y-1">
                        <span>Failures: {inc.failureCount} ({inc.consecutiveFailures} consecutive)</span>
                        <span>· First seen {formatRelativeTime(inc.firstSeenAt)}</span>
                        <span>· Last seen {formatRelativeTime(inc.lastSeenAt)}</span>
                        <span>· {renderNotificationSummary(inc.notificationStatus)}</span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      <Button
                        variant="outline"
                        size="xs"
                        onClick={() => onOpenDiagnoseIncident(inc.id)}
                      >
                        <Stethoscope className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Error Doctor</span>
                      </Button>

                      {canWrite && inc.status === 'open' && (
                        <Button
                          variant="outline"
                          size="xs"
                          loading={busyId === inc.id}
                          onClick={() => handleTransition(inc.id, 'acknowledged')}
                        >
                          Acknowledge
                        </Button>
                      )}
                      {canWrite && (inc.status === 'open' || inc.status === 'acknowledged') && (
                        <Button
                          variant="outline"
                          size="xs"
                          loading={busyId === inc.id}
                          onClick={() => handleTransition(inc.id, 'investigating')}
                        >
                          Investigate
                        </Button>
                      )}
                      {canWrite && inc.status !== 'resolved' && (
                        <Button
                          variant="primary"
                          size="xs"
                          loading={busyId === inc.id}
                          onClick={() => handleTransition(inc.id, 'resolved')}
                        >
                          Resolve
                        </Button>
                      )}
                      <Button
                        variant="ghost"
                        size="xs"
                        onClick={() => handleToggleExpand(inc.id)}
                      >
                        <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{isExpanded ? 'Hide Timeline' : 'Timeline'}</span>
                      </Button>
                    </div>
                  </div>

                  {isExpanded && (
                    <div className="pt-3 border-t border-zinc-200 dark:border-zinc-800 space-y-3">
                      {events.length === 0 ? (
                        <div className="text-zinc-500 dark:text-zinc-400">Loading timeline events...</div>
                      ) : (
                        <div className="space-y-1.5">
                          {events.map((ev) => (
                            <div
                              key={ev.id}
                              className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 py-1.5 border-b border-zinc-100 dark:border-zinc-800/60 last:border-b-0"
                            >
                              <div>
                                <span className="font-mono text-[11px] text-zinc-500 dark:text-zinc-400 mr-2">
                                  [{ev.eventType}]
                                </span>
                                <span className="text-zinc-800 dark:text-zinc-200">{ev.message}</span>
                                {(ev.actorName || ev.actorEmail) && (
                                  <span className="text-zinc-500 dark:text-zinc-400 ml-2">
                                    by {ev.actorName || ev.actorEmail}
                                  </span>
                                )}
                              </div>
                              <span className="font-mono tabular-nums text-[11px] text-zinc-500 dark:text-zinc-400 shrink-0">
                                {formatDateTime(ev.createdAt)}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}

                      {canWrite && (
                        <form onSubmit={(e) => handleAddNote(e, inc.id)} className="flex items-center gap-2 pt-1">
                          <Input
                            type="text"
                            compact
                            aria-label="Add incident timeline note"
                            value={noteInput}
                            onChange={(e) => setNoteInput(e.target.value)}
                            placeholder="Add investigation note or mitigation step..."
                            className="flex-1"
                          />
                          <Button type="submit" variant="outline" size="xs" loading={busyId === inc.id}>
                            <MessageSquarePlus className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Add Note</span>
                          </Button>
                        </form>
                      )}
                    </div>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
