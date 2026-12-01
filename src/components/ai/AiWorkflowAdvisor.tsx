import { useState } from 'react';
import { CheckCircle2, ShieldAlert, Sparkles, XCircle } from 'lucide-react';
import { apiFetch } from '../../lib/api';
import type { AiWorkflowProposalItem } from '../../types/api';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { FeedbackBanner } from '../ui/FeedbackBanner';
import { Textarea } from '../ui/FormControls';
import { useToast } from '../ui/ToastProvider';

interface AiWorkflowAdvisorProps {
  domain: 'dns' | 'proxy' | 'security' | 'worker' | 'deployment' | 'ai_gateway';
  title: string;
  description: string;
  placeholder: string;
  accountId?: string;
  zoneId?: string;
  gatewayId?: string;
  context?: Record<string, unknown>;
  onExecuted?: () => Promise<void> | void;
}

export function AiWorkflowAdvisor({
  domain,
  title,
  description,
  placeholder,
  accountId,
  zoneId,
  gatewayId,
  context,
  onExecuted,
}: AiWorkflowAdvisorProps) {
  const toast = useToast();
  const [question, setQuestion] = useState('');
  const [analyzing, setAnalyzing] = useState(false);
  const [executing, setExecuting] = useState(false);
  const [confirmChecked, setConfirmChecked] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [analysis, setAnalysis] = useState<{
    providerUsed: string;
    summary: string;
    explanation: string;
    recommendations: string[];
  } | null>(null);
  const [proposal, setProposal] = useState<AiWorkflowProposalItem | null>(null);

  const handleAnalyze = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!question.trim()) return;
    setAnalyzing(true);
    setError(null);
    setConfirmChecked(false);
    try {
      const res = await apiFetch<{
        providerUsed: string;
        analysis: { summary: string; explanation: string; recommendations: string[] };
        proposal: AiWorkflowProposalItem | null;
      }>('/api/ai/workflows/diagnose-and-propose', {
        method: 'POST',
        body: JSON.stringify({
          domain,
          question: question.trim(),
          accountId: accountId || undefined,
          zoneId: zoneId || undefined,
          gatewayId: gatewayId || undefined,
          context,
        }),
      });
      setAnalysis({ providerUsed: res.providerUsed, ...res.analysis });
      setProposal(res.proposal);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'AI workflow analysis failed');
    } finally {
      setAnalyzing(false);
    }
  };

  const handleConfirmExecute = async () => {
    if (!proposal || !confirmChecked) return;
    setExecuting(true);
    setError(null);
    try {
      const res = await apiFetch<{ proposal: AiWorkflowProposalItem }>(
        `/api/ai/workflows/proposals/${proposal.id}/confirm`,
        {
          method: 'POST',
          body: JSON.stringify({ confirm: true }),
        }
      );
      setProposal(res.proposal);
      toast.success(`Executed validated proposal: ${res.proposal.title}`);
      if (onExecuted) await onExecuted();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to execute proposed change';
      setError(msg);
      toast.error(msg);
    } finally {
      setExecuting(false);
    }
  };

  const handleReject = async () => {
    if (!proposal) return;
    setExecuting(true);
    try {
      const res = await apiFetch<{ proposal: AiWorkflowProposalItem }>(
        `/api/ai/workflows/proposals/${proposal.id}/reject`,
        { method: 'POST' }
      );
      setProposal(res.proposal);
      toast.info('Dismissed proposed change.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to reject proposal');
    } finally {
      setExecuting(false);
    }
  };

  return (
    <Card padding="md" className="space-y-3 text-xs">
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="flex items-center gap-1.5 font-semibold text-sm text-zinc-950 dark:text-zinc-50">
            <Sparkles className="w-4 h-4 text-orange-600" />
            <span>{title}</span>
          </div>
          <p className="text-zinc-500 dark:text-zinc-400 mt-0.5">{description}</p>
        </div>
      </div>

      {error && <FeedbackBanner variant="error" message={error} onDismiss={() => setError(null)} />}

      <form onSubmit={handleAnalyze} className="space-y-2.5">
        <Textarea
          rows={2}
          required
          aria-label={title}
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder={placeholder}
        />
        <div className="flex justify-end">
          <Button type="submit" variant="outline" size="xs" loading={analyzing}>
            <Sparkles className="w-3.5 h-3.5" />
            <span>Analyze &amp; Validate Proposal</span>
          </Button>
        </div>
      </form>

      {analysis && (
        <div className="border-t border-zinc-200 dark:border-zinc-800 pt-3 space-y-2">
          <div className="font-semibold text-zinc-950 dark:text-zinc-50">{analysis.summary}</div>
          <p className="text-zinc-700 dark:text-zinc-300 leading-relaxed">{analysis.explanation}</p>
          {analysis.recommendations.length > 0 && (
            <ul className="list-disc pl-4 space-y-1 text-zinc-600 dark:text-zinc-400">
              {analysis.recommendations.map((rec, i) => (
                <li key={i}>{rec}</li>
              ))}
            </ul>
          )}
        </div>
      )}

      {proposal && (
        <div className="p-3 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/80 dark:bg-zinc-950/60 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="font-medium text-zinc-950 dark:text-zinc-50">
              Proposed Action: <span className="font-mono">{proposal.actionType}</span>
            </div>
            {proposal.validationStatus === 'valid' ? (
              <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-medium">
                <CheckCircle2 className="w-3.5 h-3.5" /> Deterministic Check Passed
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 text-red-700 dark:text-red-400 font-medium">
                <XCircle className="w-3.5 h-3.5" /> Blocked by Deterministic Validator
              </span>
            )}
          </div>

          {proposal.validationErrors.length > 0 && (
            <FeedbackBanner
              variant="error"
              message={proposal.validationErrors.join(' ')}
            />
          )}

          {proposal.validationWarnings.length > 0 && (
            <FeedbackBanner
              variant="warning"
              message={proposal.validationWarnings.join(' ')}
            />
          )}

          <pre className="p-2.5 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 font-mono text-[11px] whitespace-pre-wrap break-all">
            {JSON.stringify({ target: proposal.target, parameters: proposal.parameters }, null, 2)}
          </pre>

          {proposal.status === 'proposed' && proposal.validationStatus === 'valid' && (
            <div className="space-y-2 pt-1">
              <label className="flex items-center gap-2 text-zinc-700 dark:text-zinc-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={confirmChecked}
                  onChange={(e) => setConfirmChecked(e.target.checked)}
                />
                <span>
                  I reviewed the deterministic preview above and confirm applying this change
                  {proposal.requiredPermission ? ` (requires ${proposal.requiredPermission})` : ''}.
                </span>
              </label>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="primary"
                  size="xs"
                  disabled={!confirmChecked}
                  loading={executing}
                  onClick={() => void handleConfirmExecute()}
                >
                  <ShieldAlert className="w-3.5 h-3.5" />
                  <span>Confirm &amp; Apply Change</span>
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="xs"
                  disabled={executing}
                  onClick={() => void handleReject()}
                >
                  Dismiss
                </Button>
              </div>
            </div>
          )}

          {proposal.status !== 'proposed' && (
            <div className="text-[11px] font-mono text-zinc-600 dark:text-zinc-400">
              Proposal status: {proposal.status}
            </div>
          )}
        </div>
      )}
    </Card>
  );
}
