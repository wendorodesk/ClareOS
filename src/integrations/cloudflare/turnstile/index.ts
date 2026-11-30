import { sha256Hex } from '../../../worker/crypto';
import type { WorkerEnv } from '../../../worker/types';
import { createCloudflareSdk, cloudflareJsonRequest, collectPaginated } from '../client';
import { normalizeCloudflareError } from '../errors';
import type { TurnstileVerifyParams, TurnstileVerifyResult } from '../types';

export const CLOUDFLARE_TURNSTILE_SITEVERIFY_URL =
  'https://challenges.cloudflare.com/turnstile/v0/siteverify';

const TURNSTILE_MAX_AGE_MS = 5 * 60 * 1000;

export function isTurnstileConfigured(env: Partial<WorkerEnv> | undefined): {
  enabled: boolean;
  siteKey: string | null;
  hasSecret: boolean;
} {
  const siteKey = env?.CLOUDFLARE_TURNSTILE_SITE_KEY?.trim() || null;
  const secretKey = env?.CLOUDFLARE_TURNSTILE_SECRET_KEY?.trim() || null;
  const explicit = env?.TURNSTILE_ENABLED;
  const enabled = explicit === 'true' || Boolean(explicit !== 'false' && secretKey && siteKey);
  return {
    enabled,
    siteKey: enabled ? siteKey : null,
    hasSecret: Boolean(secretKey),
  };
}

function getAllowedTurnstileHostnames(env: Partial<WorkerEnv>, expectedHostname?: string): string[] {
  const allowed = new Set<string>();
  if (expectedHostname) {
    allowed.add(expectedHostname.toLowerCase());
  }
  const csv = env.TURNSTILE_ALLOWED_HOSTNAMES;
  if (csv) {
    for (const part of csv.split(',')) {
      const h = part.trim().toLowerCase();
      if (h) allowed.add(h);
    }
  }
  if (env.APP_URL) {
    try {
      allowed.add(new URL(env.APP_URL).hostname.toLowerCase());
    } catch {
      // ignore invalid APP_URL
    }
  }
  return Array.from(allowed);
}

export async function verifyTurnstileToken(
  env: Pick<WorkerEnv, 'DB' | 'fetchImpl' | 'CLOUDFLARE_TURNSTILE_SECRET_KEY' | 'CLOUDFLARE_TURNSTILE_SITE_KEY' | 'TURNSTILE_ENABLED' | 'TURNSTILE_ALLOWED_HOSTNAMES' | 'APP_URL'>,
  params: TurnstileVerifyParams
): Promise<TurnstileVerifyResult> {
  const cfg = isTurnstileConfigured(env);
  const secret = env.CLOUDFLARE_TURNSTILE_SECRET_KEY?.trim();

  if (!cfg.enabled) {
    return { verified: true, bypassed: true };
  }

  // Fail closed when Turnstile is explicitly enabled without secret key
  if (!secret) {
    return {
      verified: false,
      bypassed: false,
      reason: 'Turnstile is enabled but server verification secret is missing.',
    };
  }

  const token = typeof params.token === 'string' ? params.token.trim() : '';
  if (!token || token.length > 4096) {
    return {
      verified: false,
      bypassed: false,
      reason: 'Turnstile verification token is required.',
    };
  }

  const tokenHash = sha256Hex(token);
  const nowIso = new Date().toISOString();

  // Prune expired used tokens opportunistically
  await env.DB.prepare(`DELETE FROM turnstile_used_tokens WHERE expires_at <= ?`)
    .bind(nowIso)
    .run()
    .catch(() => undefined);

  const alreadyUsed = await env.DB.prepare(
    `SELECT token_hash FROM turnstile_used_tokens WHERE token_hash = ?`
  )
    .bind(tokenHash)
    .first<{ token_hash: string }>();

  if (alreadyUsed) {
    return {
      verified: false,
      bypassed: false,
      reason: 'Turnstile verification token has already been consumed.',
    };
  }

  const form = new URLSearchParams();
  form.set('secret', secret);
  form.set('response', token);
  if (params.remoteIp && params.remoteIp !== 'unknown') {
    form.set('remoteip', params.remoteIp);
  }

  const fetchFn = env.fetchImpl ?? globalThis.fetch.bind(globalThis);
  let verifyRes: Response;
  try {
    verifyRes = await fetchFn(CLOUDFLARE_TURNSTILE_SITEVERIFY_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: form.toString(),
    });
  } catch {
    return {
      verified: false,
      bypassed: false,
      reason: 'Unable to reach Cloudflare Turnstile verification service.',
    };
  }

  const data = (await verifyRes.json().catch(() => null)) as {
    success?: boolean;
    hostname?: string;
    action?: string;
    challenge_ts?: string;
    'error-codes'?: string[];
  } | null;

  if (!verifyRes.ok || !data?.success) {
    return {
      verified: false,
      bypassed: false,
      reason: data?.['error-codes']?.length
        ? `Turnstile verification failed (${data['error-codes'].join(', ')})`
        : 'Turnstile verification failed.',
    };
  }

  if (params.expectedAction && data.action && data.action !== params.expectedAction) {
    return {
      verified: false,
      bypassed: false,
      reason: 'Turnstile action mismatch.',
    };
  }

  const allowedHosts = getAllowedTurnstileHostnames(env, params.expectedHostname);
  if (allowedHosts.length > 0 && data.hostname) {
    const gotHost = data.hostname.toLowerCase();
    if (!allowedHosts.includes(gotHost)) {
      return {
        verified: false,
        bypassed: false,
        reason: `Turnstile hostname mismatch (${gotHost}).`,
      };
    }
  }

  if (data.challenge_ts) {
    const tsMs = Date.parse(data.challenge_ts);
    if (Number.isFinite(tsMs) && Date.now() - tsMs > TURNSTILE_MAX_AGE_MS) {
      return {
        verified: false,
        bypassed: false,
        reason: 'Turnstile challenge token has expired.',
      };
    }
  }

  // Record consumed token atomically for replay protection
  const expiresAtIso = new Date(Date.now() + 10 * 60 * 1000).toISOString();
  const insertRes = await env.DB.prepare(
    `INSERT OR IGNORE INTO turnstile_used_tokens (token_hash, action, hostname, expires_at, created_at)
     VALUES (?, ?, ?, ?, ?)`
  )
    .bind(
      tokenHash,
      data.action ?? params.expectedAction ?? null,
      data.hostname ?? null,
      expiresAtIso,
      nowIso
    )
    .run();

  if (Number(insertRes.meta?.changes ?? 0) === 0) {
    return {
      verified: false,
      bypassed: false,
      reason: 'Turnstile verification token replay detected.',
    };
  }

  return {
    verified: true,
    bypassed: false,
    hostname: data.hostname,
    action: data.action,
    challengeTs: data.challenge_ts,
  };
}

// --- Turnstile Widget Management via Cloudflare SDK ---

export async function listTurnstileWidgets(env: Pick<WorkerEnv, 'fetchImpl'>, token: string, accountId: string) {
  try {
    const sdk = createCloudflareSdk(token, env);
    return await collectPaginated(sdk.turnstile.widgets.list({ account_id: accountId }));
  } catch (err) {
    try {
      const res = await cloudflareJsonRequest<unknown[]>(
        env,
        token,
        `/accounts/${encodeURIComponent(accountId)}/challenges/widgets`
      );
      return Array.isArray(res.result) ? res.result : [];
    } catch {
      throw normalizeCloudflareError(err, 'Failed to list Turnstile widgets');
    }
  }
}

export async function createTurnstileWidget(
  env: Pick<WorkerEnv, 'fetchImpl'>,
  token: string,
  accountId: string,
  input: {
    name: string;
    domains: string[];
    mode?: 'non-interactive' | 'invisible' | 'managed';
  }
) {
  try {
    const sdk = createCloudflareSdk(token, env);
    return await sdk.turnstile.widgets.create({
      account_id: accountId,
      name: input.name.trim(),
      domains: input.domains.map((d) => d.trim().toLowerCase()).filter(Boolean),
      mode: input.mode ?? 'managed',
    });
  } catch (err) {
    try {
      const res = await cloudflareJsonRequest<Record<string, unknown>>(
        env,
        token,
        `/accounts/${encodeURIComponent(accountId)}/challenges/widgets`,
        {
          method: 'POST',
          body: JSON.stringify({
            name: input.name.trim(),
            domains: input.domains.map((d) => d.trim().toLowerCase()).filter(Boolean),
            mode: input.mode ?? 'managed',
          }),
        }
      );
      return res.result;
    } catch {
      throw normalizeCloudflareError(err, 'Failed to create Turnstile widget');
    }
  }
}

export async function deleteTurnstileWidget(
  env: Pick<WorkerEnv, 'fetchImpl'>,
  token: string,
  accountId: string,
  sitekey: string
) {
  const res = await cloudflareJsonRequest<Record<string, unknown>>(
    env,
    token,
    `/accounts/${encodeURIComponent(accountId)}/challenges/widgets/${encodeURIComponent(sitekey)}`,
    { method: 'DELETE' }
  );
  return res.result;
}
