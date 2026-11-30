import React, { useCallback, useEffect, useId, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  Eye,
  EyeOff,
  History,
  KeyRound,
  Laptop,
  Link2,
  LogOut,
  MailCheck,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  UserCheck,
} from 'lucide-react';
import { apiFetch, formatDateTime, formatRelativeTime } from '../lib/api';
import type { AuthUser, LoginHistoryRecord, PasskeyRecord, SessionRecord } from '../types/api';
import { DocHelpButton } from './DocsView';
import { StatusIndicator } from './StatusIndicator';
import { Button } from './ui/Button';
import { Card, MetricCard, SectionCard } from './ui/Card';
import { ConfirmDialog } from './ui/ConfirmDialog';
import { EmptyState } from './ui/EmptyState';
import { FeedbackBanner } from './ui/FeedbackBanner';
import { FormField, Input } from './ui/FormControls';
import { PageHeader } from './ui/PageHeader';
import { TableSkeleton } from './ui/Skeleton';
import { useToast } from './ui/ToastProvider';

interface IdentitySecurityViewProps {
  currentUser: AuthUser;
  onUserUpdated: () => Promise<void>;
  onOpenDoc?: (docPath: string, anchor?: string | null) => void;
}

type ConfirmAction =
  | { type: 'remove-passkey'; id: string; label: string }
  | { type: 'revoke-session'; id: string; label: string }
  | { type: 'revoke-all-sessions' }
  | { type: 'unlink-oauth'; id: string; provider: string; email: string }
  | { type: 'disable-mfa' };

function abToBase64Url(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToUint8Array(str: string): Uint8Array {
  const padded = str.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((str.length + 3) % 4);
  const bin = atob(padded);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export function IdentitySecurityView({ currentUser, onUserUpdated, onOpenDoc }: IdentitySecurityViewProps) {
  const toast = useToast();
  const baseId = useId();

  const [fullName, setFullName] = useState(currentUser.fullName);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [verifyToken, setVerifyToken] = useState('');

  // MFA state
  const [mfaSetup, setMfaSetup] = useState<{ secret: string; otpauthUri: string } | null>(null);
  const [mfaVerifyCode, setMfaVerifyCode] = useState('');
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null);
  const [disableMfaPassword, setDisableMfaPassword] = useState('');
  const [disableMfaCode, setDisableMfaCode] = useState('');
  const [showDisablePassword, setShowDisablePassword] = useState(false);

  // WebAuthn, Sessions, Login History, Linked SSO
  const [passkeys, setPasskeys] = useState<PasskeyRecord[]>([]);
  const [deviceName, setDeviceName] = useState('Workstation Passkey');
  const [sessions, setSessions] = useState<SessionRecord[]>([]);
  const [loginHistory, setLoginHistory] = useState<LoginHistoryRecord[]>([]);
  const [linkedOAuth, setLinkedOAuth] = useState<
    Array<{ id: string; provider: string; email: string; display_name: string | null; created_at: string }>
  >([]);
  const [loadingData, setLoadingData] = useState(true);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmAction, setConfirmAction] = useState<ConfirmAction | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  useEffect(() => {
    setFullName(currentUser.fullName);
  }, [currentUser.fullName]);

  const loadSecurityData = useCallback(async () => {
    setLoadingData(true);
    try {
      const [pkRes, sessRes, histRes, ssoRes] = await Promise.all([
        apiFetch<{ passkeys: PasskeyRecord[] }>('/api/auth/passkeys'),
        apiFetch<{ sessions: SessionRecord[] }>('/api/auth/sessions'),
        apiFetch<{ history: LoginHistoryRecord[] }>('/api/auth/login-history'),
        apiFetch<{
          linkedAccounts: Array<{ id: string; provider: string; email: string; display_name: string | null; created_at: string }>;
        }>('/api/auth/oauth/linked'),
      ]);
      setPasskeys(pkRes.passkeys);
      setSessions(sessRes.sessions);
      setLoginHistory(histRes.history);
      setLinkedOAuth(ssoRes.linkedAccounts);
    } catch {
      // Non-fatal initial load
    } finally {
      setLoadingData(false);
    }
  }, []);

  useEffect(() => {
    loadSecurityData();
  }, [loadSecurityData]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setBusy(true);
    try {
      await apiFetch('/api/auth/profile', {
        method: 'PATCH',
        body: JSON.stringify({ fullName }),
      });
      await onUserUpdated();
      setFeedback({ type: 'success', message: 'Profile updated.' });
      toast.success('Profile updated.');
    } catch (err) {
      setFeedback({ type: 'error', message: err instanceof Error ? err.message : 'Failed to update profile' });
    } finally {
      setBusy(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setBusy(true);
    try {
      await apiFetch('/api/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      setCurrentPassword('');
      setNewPassword('');
      await loadSecurityData();
      setFeedback({ type: 'success', message: 'Password updated and other sessions revoked.' });
      toast.success('Password rotated and other sessions revoked.');
    } catch (err) {
      setFeedback({ type: 'error', message: err instanceof Error ? err.message : 'Failed to update password' });
    } finally {
      setBusy(false);
    }
  };

  const handleResendVerification = async () => {
    setFeedback(null);
    try {
      const res = await apiFetch<{ message: string }>('/api/auth/resend-verification', { method: 'POST' });
      setFeedback({ type: 'success', message: res.message });
    } catch (err) {
      setFeedback({ type: 'error', message: err instanceof Error ? err.message : 'Failed to send verification' });
    }
  };

  const handleVerifyEmailToken = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    try {
      await apiFetch('/api/auth/verify-email', {
        method: 'POST',
        body: JSON.stringify({ token: verifyToken.trim() }),
      });
      setVerifyToken('');
      await onUserUpdated();
      setFeedback({ type: 'success', message: 'Email address verified.' });
      toast.success('Email address verified.');
    } catch (err) {
      setFeedback({ type: 'error', message: err instanceof Error ? err.message : 'Verification failed' });
    }
  };

  const handleStartMfa = async () => {
    setFeedback(null);
    try {
      const res = await apiFetch<{ secret: string; otpauthUri: string }>('/api/auth/mfa/setup', { method: 'POST' });
      setMfaSetup(res);
    } catch (err) {
      setFeedback({ type: 'error', message: err instanceof Error ? err.message : 'Failed to initialize MFA setup' });
    }
  };

  const handleEnableMfa = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    try {
      const res = await apiFetch<{ recoveryCodes: string[] }>('/api/auth/mfa/enable', {
        method: 'POST',
        body: JSON.stringify({ code: mfaVerifyCode.trim() }),
      });
      setRecoveryCodes(res.recoveryCodes);
      setMfaSetup(null);
      setMfaVerifyCode('');
      await onUserUpdated();
      setFeedback({ type: 'success', message: 'TOTP MFA enabled. Save your recovery codes securely.' });
      toast.success('TOTP MFA enabled.');
    } catch (err) {
      setFeedback({ type: 'error', message: err instanceof Error ? err.message : 'Failed to enable MFA' });
    }
  };

  const handleDisableMfaSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setConfirmAction({ type: 'disable-mfa' });
  };

  const handleRegisterPasskey = async () => {
    if (!window.PublicKeyCredential) {
      setFeedback({ type: 'error', message: 'WebAuthn passkeys are not supported in this browser.' });
      return;
    }
    setFeedback(null);
    try {
      const opts = await apiFetch<{
        challenge: string;
        rp: { name: string; id: string };
        user: { id: string; name: string; displayName: string };
        pubKeyCredParams: Array<{ type: 'public-key'; alg: number }>;
        excludeCredentials: Array<{ id: string }>;
        authenticatorSelection?: AuthenticatorSelectionCriteria;
        attestation?: AttestationConveyancePreference;
        timeout: number;
      }>('/api/auth/passkeys/register-options', { method: 'POST' });

      const cred = (await navigator.credentials.create({
        publicKey: {
          challenge: base64UrlToUint8Array(opts.challenge) as BufferSource,
          rp: opts.rp,
          user: {
            id: new TextEncoder().encode(opts.user.id) as BufferSource,
            name: opts.user.name,
            displayName: opts.user.displayName,
          },
          pubKeyCredParams: opts.pubKeyCredParams.map((p) => ({ type: 'public-key' as const, alg: p.alg })),
          excludeCredentials: opts.excludeCredentials.map((e) => ({
            type: 'public-key' as const,
            id: base64UrlToUint8Array(e.id) as BufferSource,
          })),
          authenticatorSelection: opts.authenticatorSelection ?? {
            residentKey: 'preferred',
            userVerification: 'preferred',
          },
          attestation: opts.attestation ?? 'none',
          timeout: opts.timeout,
        },
      })) as PublicKeyCredential | null;

      if (!cred) return;
      const att = cred.response as AuthenticatorAttestationResponse;
      if (!att?.attestationObject || !att?.clientDataJSON) {
        setFeedback({ type: 'error', message: 'Authenticator did not return valid attestation data.' });
        return;
      }

      const authData = att.getAuthenticatorData?.();
      await apiFetch('/api/auth/passkeys/register-verify', {
        method: 'POST',
        body: JSON.stringify({
          credentialId: abToBase64Url(cred.rawId),
          attestationObject: abToBase64Url(att.attestationObject),
          clientDataJSON: abToBase64Url(att.clientDataJSON),
          ...(authData ? { authenticatorData: abToBase64Url(authData) } : {}),
          deviceName: deviceName.trim() || 'Platform Passkey',
          transports: att.getTransports?.() ?? [],
        }),
      });
      await loadSecurityData();
      setFeedback({ type: 'success', message: 'Passkey registered.' });
      toast.success('Passkey registered.');
    } catch (err) {
      setFeedback({ type: 'error', message: err instanceof Error ? err.message : 'Passkey registration failed' });
    }
  };

  const executeConfirmedAction = async () => {
    if (!confirmAction) return;
    setConfirmBusy(true);
    setFeedback(null);
    try {
      if (confirmAction.type === 'remove-passkey') {
        await apiFetch(`/api/auth/passkeys/${confirmAction.id}`, { method: 'DELETE' });
        await loadSecurityData();
        toast.success(`Passkey "${confirmAction.label}" removed.`);
      } else if (confirmAction.type === 'revoke-session') {
        await apiFetch(`/api/auth/sessions/${confirmAction.id}`, { method: 'DELETE' });
        await loadSecurityData();
        toast.success('Session revoked.');
      } else if (confirmAction.type === 'revoke-all-sessions') {
        await apiFetch('/api/auth/sessions', { method: 'DELETE' });
        await loadSecurityData();
        setFeedback({ type: 'success', message: 'All other active sessions were signed out.' });
        toast.success('All other active sessions signed out.');
      } else if (confirmAction.type === 'unlink-oauth') {
        await apiFetch(`/api/auth/oauth/linked/${confirmAction.id}`, { method: 'DELETE' });
        await loadSecurityData();
        toast.success(`Unlinked ${confirmAction.provider} account.`);
      } else if (confirmAction.type === 'disable-mfa') {
        await apiFetch('/api/auth/mfa/disable', {
          method: 'POST',
          body: JSON.stringify({ password: disableMfaPassword, code: disableMfaCode.trim() }),
        });
        setDisableMfaPassword('');
        setDisableMfaCode('');
        setRecoveryCodes(null);
        await onUserUpdated();
        setFeedback({ type: 'success', message: 'TOTP MFA disabled.' });
        toast.success('TOTP MFA disabled.');
      }
      setConfirmAction(null);
    } catch (err) {
      setFeedback({ type: 'error', message: err instanceof Error ? err.message : 'Security action failed' });
      setConfirmAction(null);
    } finally {
      setConfirmBusy(false);
    }
  };

  const copyText = (text: string, label: string) => {
    navigator.clipboard?.writeText(text);
    toast.info(`Copied ${label} to clipboard.`);
  };

  return (
    <div className="space-y-6 max-w-5xl">
      <PageHeader
        eyebrow="Governance & Security"
        title="Security Center & Identity"
        description="Manage your ClareOS profile, authenticator MFA, WebAuthn passkeys, active device sessions, and sign-in audit trail."
        actions={
          <DocHelpButton
            label="Security & MFA Guide"
            onClick={onOpenDoc ? () => onOpenDoc('administration/mfa-and-passkeys.md') : undefined}
          />
        }
      />

      {feedback && (
        <FeedbackBanner
          variant={feedback.type}
          message={feedback.message}
          onDismiss={() => setFeedback(null)}
        />
      )}

      {/* Security Posture KPI Summary */}
      <div className="grid grid-cols-1 min-[420px]:grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricCard
          label="Email Verification"
          value={currentUser.emailVerified ? 'Verified' : 'Pending'}
          variant={currentUser.emailVerified ? 'emerald' : 'amber'}
          icon={MailCheck}
          hint={currentUser.email}
        />
        <MetricCard
          label="Authenticator MFA"
          value={currentUser.mfaEnabled ? 'Active' : 'Off'}
          variant={currentUser.mfaEnabled ? 'emerald' : 'amber'}
          icon={currentUser.mfaEnabled ? ShieldCheck : ShieldAlert}
          hint={currentUser.mfaEnabled ? 'TOTP required at sign-in' : 'Enable TOTP protection'}
        />
        <MetricCard
          label="WebAuthn Passkeys"
          value={passkeys.length}
          variant="orange"
          icon={KeyRound}
          hint="Hardware or platform biometric"
        />
        <MetricCard
          label="Active Sessions"
          value={sessions.length}
          variant="indigo"
          icon={Laptop}
          hint="24h idle · 7d max lifetime"
        />
      </div>

      {/* Email Verification & Profile */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <SectionCard
          title="Account Profile"
          icon={UserCheck}
          variant="neutral"
          actions={<StatusIndicator status={currentUser.emailVerified ? 'Verified' : 'Pending'} />}
        >
          <div className="space-y-4 text-xs">
            <form onSubmit={handleSaveProfile} className="space-y-4">
              <FormField id={`${baseId}-fullname`} label="Full Name" required>
                <Input
                  id={`${baseId}-fullname`}
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                />
              </FormField>

              <FormField id={`${baseId}-email`} label="Primary Email">
                <Input
                  id={`${baseId}-email`}
                  type="email"
                  disabled
                  mono
                  value={currentUser.email}
                />
              </FormField>

              <div className="flex flex-wrap items-center gap-2.5">
                <Button type="submit" variant="primary" size="md" loading={busy}>
                  Save Profile
                </Button>
                {!currentUser.emailVerified && (
                  <Button variant="outline" size="md" onClick={handleResendVerification}>
                    Issue Verification Token
                  </Button>
                )}
              </div>
            </form>
            {!currentUser.emailVerified && (
              <form
                onSubmit={handleVerifyEmailToken}
                className="pt-3 border-t border-stone-200 dark:border-[#35241a] flex flex-wrap sm:flex-nowrap gap-2"
              >
                <Input
                  type="text"
                  mono
                  aria-label="Email verification token"
                  value={verifyToken}
                  onChange={(e) => setVerifyToken(e.target.value)}
                  placeholder="Paste email verification token"
                  className="flex-1"
                />
                <Button type="submit" variant="outline" size="md">
                  Verify
                </Button>
              </form>
            )}
          </div>
        </SectionCard>

        <SectionCard title="Password Rotation" icon={Shield} variant="neutral">
          <form onSubmit={handleChangePassword} className="space-y-4 text-xs">
            <FormField id={`${baseId}-cur-pw`} label="Current Password" required>
              <div className="relative">
                <Input
                  id={`${baseId}-cur-pw`}
                  type={showCurrentPassword ? 'text' : 'password'}
                  required
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  className="pr-9"
                />
                <button
                  type="button"
                  onClick={() => setShowCurrentPassword((v) => !v)}
                  aria-label={showCurrentPassword ? 'Hide current password' : 'Show current password'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-stone-400 hover:text-stone-600 dark:hover:text-stone-200"
                >
                  {showCurrentPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </FormField>

            <FormField id={`${baseId}-new-pw`} label="New Password (min 8 characters)" required>
              <div className="relative">
                <Input
                  id={`${baseId}-new-pw`}
                  type={showNewPassword ? 'text' : 'password'}
                  required
                  minLength={8}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="pr-9"
                />
                <button
                  type="button"
                  onClick={() => setShowNewPassword((v) => !v)}
                  aria-label={showNewPassword ? 'Hide new password' : 'Show new password'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-stone-400 hover:text-stone-600 dark:hover:text-stone-200"
                >
                  {showNewPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </FormField>

            <Button type="submit" variant="primary" size="md" loading={busy}>
              Update Password &amp; Sign Out Other Devices
            </Button>
          </form>
        </SectionCard>
      </div>

      {/* Two-Factor Authentication (TOTP) */}
      <SectionCard
        title="Authenticator App (TOTP MFA)"
        description="Enforce a rotating 6-digit authenticator verification code on sign-in."
        icon={ShieldCheck}
        variant={currentUser.mfaEnabled ? 'emerald' : 'neutral'}
        actions={
          <div className="flex items-center gap-2">
            <StatusIndicator status={currentUser.mfaEnabled ? 'Active' : 'Disabled'} />
            {!currentUser.mfaEnabled && !mfaSetup && (
              <Button variant="primary" size="sm" onClick={handleStartMfa}>
                Configure TOTP MFA
              </Button>
            )}
          </div>
        }
      >
        <div className="space-y-4 text-xs">
          {!mfaSetup && !recoveryCodes && !currentUser.mfaEnabled && (
            <p className="text-stone-600 dark:text-stone-300">
              Protect this account with any standard RFC-6238 authenticator app (1Password, Bitwarden, Google Authenticator).
            </p>
          )}

          {mfaSetup && (
            <form
              onSubmit={handleEnableMfa}
              className="p-4 rounded-xl border border-stone-200 dark:border-[#35241a] bg-orange-50/40 dark:bg-[#120c09] space-y-3"
            >
              <div className="font-medium text-stone-900 dark:text-white">
                Add this setup key to Google Authenticator, 1Password, or Bitwarden:
              </div>
              <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
                <code className="flex-1 min-w-0 p-2.5 rounded-lg bg-white dark:bg-[#1a120d] border border-stone-200 dark:border-[#35241a] font-mono select-all break-all">
                  {mfaSetup.secret}
                </code>
                <Button variant="outline" size="md" onClick={() => copyText(mfaSetup.otpauthUri, 'otpauth URI')}>
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copy URI</span>
                </Button>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Input
                  type="text"
                  required
                  mono
                  aria-label="6-digit authenticator code"
                  value={mfaVerifyCode}
                  onChange={(e) => setMfaVerifyCode(e.target.value)}
                  placeholder="Enter 6-digit authenticator code"
                  className="max-w-xs tabular-nums"
                />
                <Button type="submit" variant="primary" size="md">
                  Verify &amp; Enable MFA
                </Button>
                <Button
                  variant="outline"
                  size="md"
                  onClick={() => {
                    setMfaSetup(null);
                    setMfaVerifyCode('');
                  }}
                >
                  Cancel
                </Button>
              </div>
            </form>
          )}

          {recoveryCodes && (
            <Card variant="amber" padding="md" className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="font-semibold text-amber-900 dark:text-amber-200">
                  Single-Use Recovery Codes (shown once — save them offline):
                </div>
                <Button
                  variant="outline"
                  size="xs"
                  onClick={() => copyText(recoveryCodes.join('\n'), 'recovery codes')}
                >
                  <Copy className="w-3 h-3" />
                  <span>Copy All</span>
                </Button>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono text-[11px] tabular-nums">
                {recoveryCodes.map((rc) => (
                  <div key={rc} className="p-2 rounded-lg bg-white dark:bg-[#16100c] border border-amber-200 dark:border-amber-900">
                    {rc}
                  </div>
                ))}
              </div>
            </Card>
          )}

          {currentUser.mfaEnabled && (
            <Card variant="rose" padding="sm">
              <form onSubmit={handleDisableMfaSubmit} className="flex flex-wrap items-center gap-2.5">
                <div className="relative">
                  <Input
                    type={showDisablePassword ? 'text' : 'password'}
                    required
                    aria-label="Current password to disable MFA"
                    value={disableMfaPassword}
                    onChange={(e) => setDisableMfaPassword(e.target.value)}
                    placeholder="Current password"
                    className="pr-9"
                  />
                  <button
                    type="button"
                    onClick={() => setShowDisablePassword((v) => !v)}
                    aria-label={showDisablePassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-stone-400 hover:text-stone-600 dark:hover:text-stone-200"
                  >
                    {showDisablePassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  </button>
                </div>
                <Input
                  type="text"
                  required
                  mono
                  aria-label="Current TOTP code"
                  value={disableMfaCode}
                  onChange={(e) => setDisableMfaCode(e.target.value)}
                  placeholder="Current TOTP code"
                  className="max-w-[180px] tabular-nums"
                />
                <Button
                  type="submit"
                  variant="outline"
                  size="md"
                  className="border-red-300 dark:border-red-900 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30"
                >
                  Disable MFA
                </Button>
              </form>
            </Card>
          )}
        </div>
      </SectionCard>

      {/* Passkeys */}
      <SectionCard
        title="Passkeys (WebAuthn)"
        description="Passwordless phishing-resistant hardware and biometric sign-in credentials."
        icon={KeyRound}
        variant="neutral"
        noPadding={passkeys.length > 0 || loadingData}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Input
              type="text"
              compact
              aria-label="Passkey device label"
              value={deviceName}
              onChange={(e) => setDeviceName(e.target.value)}
              placeholder="Device name"
              className="w-44"
            />
            <Button variant="primary" size="sm" onClick={handleRegisterPasskey}>
              Register Passkey
            </Button>
          </div>
        }
      >
        {loadingData && passkeys.length === 0 ? (
          <TableSkeleton rows={2} columns={4} />
        ) : passkeys.length === 0 ? (
          <EmptyState
            icon={KeyRound}
            title="No passkeys registered"
            description="Register a hardware security key or platform biometric passkey for faster phishing-resistant sign-in."
          />
        ) : (
          <div className="overflow-x-auto text-xs">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-stone-200 dark:border-[#35241a] text-stone-500 dark:text-stone-400 bg-orange-50/50 dark:bg-[#120c09]">
                  <th className="py-2.5 px-4 font-medium">Device</th>
                  <th className="py-2.5 px-4 font-medium">Created</th>
                  <th className="py-2.5 px-4 font-medium">Last Used</th>
                  <th className="py-2.5 px-4 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100 dark:divide-[#2a1d15]">
                {passkeys.map((pk) => (
                  <tr key={pk.id} className="hover:bg-orange-50/40 dark:hover:bg-[#221710]/60 transition-colors">
                    <td className="py-3 px-4 font-medium text-stone-900 dark:text-white">{pk.device_name}</td>
                    <td className="py-3 px-4 font-mono tabular-nums text-stone-500 dark:text-stone-400">{formatDateTime(pk.created_at)}</td>
                    <td className="py-3 px-4 font-mono tabular-nums text-stone-500 dark:text-stone-400">{formatRelativeTime(pk.last_used_at)}</td>
                    <td className="py-3 px-4 text-right">
                      <Button
                        variant="ghost"
                        size="xs"
                        onClick={() => setConfirmAction({ type: 'remove-passkey', id: pk.id, label: pk.device_name })}
                        aria-label={`Remove passkey ${pk.device_name}`}
                        className="text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Remove</span>
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>

      {/* Active Sessions & Device Revocation */}
      <SectionCard
        title="Active Sessions & Devices"
        description="Sessions enforce a 24h sliding idle timeout and 7d absolute lifetime."
        icon={Laptop}
        variant="neutral"
        noPadding={sessions.length > 0 || loadingData}
        actions={
          sessions.length > 1 ? (
            <Button
              variant="outline"
              size="sm"
              onClick={() => setConfirmAction({ type: 'revoke-all-sessions' })}
              className="border-red-300 dark:border-red-900 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Revoke All Other Sessions</span>
            </Button>
          ) : undefined
        }
      >
        {loadingData && sessions.length === 0 ? (
          <TableSkeleton rows={3} columns={5} />
        ) : sessions.length === 0 ? (
          <EmptyState
            icon={Laptop}
            title="No active sessions found"
            description="Your current and recent device sessions will appear here."
          />
        ) : (
          <div className="overflow-x-auto text-xs">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-stone-200 dark:border-[#35241a] text-stone-500 dark:text-stone-400 bg-orange-50/50 dark:bg-[#120c09]">
                  <th className="py-2.5 px-4 font-medium">Device &amp; Method</th>
                  <th className="py-2.5 px-4 font-medium">Organization</th>
                  <th className="py-2.5 px-4 font-medium">IP Address</th>
                  <th className="py-2.5 px-4 font-medium">Last Active</th>
                  <th className="py-2.5 px-4 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100 dark:divide-[#2a1d15]">
                {sessions.map((s) => (
                  <tr key={s.id} className="hover:bg-orange-50/40 dark:hover:bg-[#221710]/60 transition-colors">
                    <td className="py-3 px-4">
                      <div className="font-medium text-stone-900 dark:text-white flex items-center gap-2">
                        <span>{s.device_label || 'Session'}</span>
                        {s.isCurrent && (
                          <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-mono text-[11px]">
                            <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                            Current
                          </span>
                        )}
                      </div>
                      <div className="font-mono text-[11px] text-stone-500 dark:text-stone-400">{s.auth_method}</div>
                    </td>
                    <td className="py-3 px-4 text-stone-700 dark:text-stone-300">{s.organization_name}</td>
                    <td className="py-3 px-4 font-mono text-stone-500 dark:text-stone-400">{s.ip_address || '—'}</td>
                    <td className="py-3 px-4 font-mono tabular-nums text-stone-500 dark:text-stone-400">
                      {formatRelativeTime(s.last_active_at || s.created_at)}
                    </td>
                    <td className="py-3 px-4 text-right">
                      {!s.isCurrent && (
                        <Button
                          variant="ghost"
                          size="xs"
                          onClick={() =>
                            setConfirmAction({
                              type: 'revoke-session',
                              id: s.id,
                              label: s.device_label || s.ip_address || s.id,
                            })
                          }
                          className="text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30"
                        >
                          Revoke
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>

      {/* Linked SSO Identities & Sign-In History */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <SectionCard
          title="Linked Sign-In Methods"
          description="Identity-only social links isolated from Cloudflare accounts and GitHub integrations."
          icon={Link2}
          variant="neutral"
          className="lg:col-span-5"
        >
          <div className="text-xs">
            {linkedOAuth.length === 0 ? (
              <EmptyState
                icon={Link2}
                title="No SSO providers linked"
                description="External social identity providers linked to your login will appear here."
              />
            ) : (
              <div className="space-y-2">
                {linkedOAuth.map((acc) => (
                  <div
                    key={acc.id}
                    className="p-3 rounded-xl border border-stone-200 dark:border-[#35241a] flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="font-medium capitalize text-stone-900 dark:text-white">{acc.provider}</div>
                      <div className="font-mono text-stone-500 dark:text-stone-400 truncate">{acc.email}</div>
                    </div>
                    <Button
                      variant="ghost"
                      size="xs"
                      onClick={() =>
                        setConfirmAction({
                          type: 'unlink-oauth',
                          id: acc.id,
                          provider: acc.provider,
                          email: acc.email,
                        })
                      }
                      className="text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 shrink-0"
                    >
                      Unlink
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </SectionCard>

        <SectionCard
          title="Recent Sign-In History"
          icon={History}
          variant="neutral"
          noPadding={loginHistory.length > 0 || loadingData}
          className="lg:col-span-7"
        >
          {loadingData && loginHistory.length === 0 ? (
            <TableSkeleton rows={4} columns={4} />
          ) : loginHistory.length === 0 ? (
            <EmptyState
              icon={History}
              title="No sign-in events recorded"
              description="Authentication attempts and IP alerts will appear in this log."
            />
          ) : (
            <div className="overflow-x-auto text-xs">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-stone-200 dark:border-[#35241a] text-stone-500 dark:text-stone-400 bg-orange-50/50 dark:bg-[#120c09]">
                    <th className="py-2.5 px-4 font-medium">Time</th>
                    <th className="py-2.5 px-4 font-medium">Method</th>
                    <th className="py-2.5 px-4 font-medium">IP</th>
                    <th className="py-2.5 px-4 font-medium">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100 dark:divide-[#2a1d15]">
                  {loginHistory.slice(0, 12).map((h) => (
                    <tr key={h.id} className="hover:bg-orange-50/40 dark:hover:bg-[#221710]/60 transition-colors">
                      <td className="py-2.5 px-4 font-mono tabular-nums text-stone-500 dark:text-stone-400 whitespace-nowrap">
                        {formatDateTime(h.created_at)}
                      </td>
                      <td className="py-2.5 px-4 font-mono text-stone-700 dark:text-stone-300">{h.method}</td>
                      <td className="py-2.5 px-4 font-mono text-stone-500 dark:text-stone-400">{h.ip_address || '—'}</td>
                      <td className="py-2.5 px-4">
                        <div className="flex items-center gap-2">
                          <StatusIndicator status={h.status} />
                          {h.is_suspicious === 1 && (
                            <span className="text-[11px] font-medium text-amber-700 dark:text-amber-400">New IP</span>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </SectionCard>
      </div>

      <ConfirmDialog
        open={confirmAction !== null}
        onClose={() => !confirmBusy && setConfirmAction(null)}
        onConfirm={executeConfirmedAction}
        busy={confirmBusy}
        variant="danger"
        title={
          confirmAction?.type === 'remove-passkey'
            ? 'Remove Passkey'
            : confirmAction?.type === 'revoke-session'
              ? 'Revoke Active Session'
              : confirmAction?.type === 'revoke-all-sessions'
                ? 'Sign Out All Other Sessions'
                : confirmAction?.type === 'unlink-oauth'
                  ? 'Unlink SSO Provider'
                  : 'Disable Two-Factor Authentication'
        }
        message={
          confirmAction?.type === 'remove-passkey'
            ? 'Removing this passkey immediately revokes passwordless sign-in from that credential.'
            : confirmAction?.type === 'revoke-session'
              ? 'The target device will be signed out immediately and require fresh authentication.'
              : confirmAction?.type === 'revoke-all-sessions'
                ? 'Every active session except your current browser session will be terminated immediately.'
                : confirmAction?.type === 'unlink-oauth'
                  ? 'Unlinking this SSO identity removes social login access via this provider.'
                  : 'Disabling TOTP MFA weakens account security by removing authenticator verification at sign-in.'
        }
        detail={
          confirmAction?.type === 'remove-passkey'
            ? confirmAction.label
            : confirmAction?.type === 'revoke-session'
              ? confirmAction.label
              : confirmAction?.type === 'unlink-oauth'
                ? `${confirmAction.provider} · ${confirmAction.email}`
                : undefined
        }
        confirmLabel={
          confirmAction?.type === 'remove-passkey'
            ? 'Remove Passkey'
            : confirmAction?.type === 'revoke-session'
              ? 'Revoke Session'
              : confirmAction?.type === 'revoke-all-sessions'
                ? 'Revoke Other Sessions'
                : confirmAction?.type === 'unlink-oauth'
                  ? 'Unlink Provider'
                  : 'Disable MFA'
        }
      />
    </div>
  );
}
