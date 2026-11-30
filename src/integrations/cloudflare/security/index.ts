import type { WorkerEnv } from '../../../worker/types';
import { CLOUDFLARE_API_BASE, createCloudflareSdk, cloudflareJsonRequest, collectPaginated } from '../client';
import { CloudflareApiException, normalizeCloudflareError } from '../errors';

export async function listAccountRulesets(env: Pick<WorkerEnv, 'fetchImpl'>, token: string, accountId: string) {
  try {
    const sdk = createCloudflareSdk(token, env);
    return await collectPaginated(sdk.rulesets.list({ account_id: accountId }));
  } catch (err) {
    try {
      const res = await cloudflareJsonRequest<unknown[]>(
        env,
        token,
        `/accounts/${encodeURIComponent(accountId)}/rulesets`
      );
      return Array.isArray(res.result) ? res.result : [];
    } catch {
      throw normalizeCloudflareError(err, 'Failed to list account WAF rulesets');
    }
  }
}

export async function listZoneRulesets(env: Pick<WorkerEnv, 'fetchImpl'>, token: string, zoneId: string) {
  try {
    const sdk = createCloudflareSdk(token, env);
    return await collectPaginated(sdk.rulesets.list({ zone_id: zoneId }));
  } catch (err) {
    try {
      const res = await cloudflareJsonRequest<unknown[]>(
        env,
        token,
        `/zones/${encodeURIComponent(zoneId)}/rulesets`
      );
      return Array.isArray(res.result) ? res.result : [];
    } catch {
      throw normalizeCloudflareError(err, 'Failed to list zone WAF rulesets');
    }
  }
}

export async function getZoneWafCustomRuleset(env: Pick<WorkerEnv, 'fetchImpl'>, token: string, zoneId: string) {
  try {
    const res = await cloudflareJsonRequest<Record<string, unknown>>(
      env,
      token,
      `/zones/${encodeURIComponent(zoneId)}/rulesets/phases/http_request_firewall_custom/entrypoint`
    );
    return res.result;
  } catch (err) {
    if (err instanceof CloudflareApiException && err.status === 404) {
      return { id: null, phase: 'http_request_firewall_custom', rules: [] };
    }
    throw normalizeCloudflareError(err, 'Failed to fetch zone WAF custom ruleset');
  }
}

export async function updateZoneWafCustomRuleset(
  env: Pick<WorkerEnv, 'fetchImpl'>,
  token: string,
  zoneId: string,
  rules: Array<{
    expression: string;
    action: 'block' | 'managed_challenge' | 'js_challenge' | 'challenge' | 'log' | 'skip';
    description?: string;
    enabled?: boolean;
  }>
) {
  const res = await cloudflareJsonRequest<Record<string, unknown>>(
    env,
    token,
    `/zones/${encodeURIComponent(zoneId)}/rulesets/phases/http_request_firewall_custom/entrypoint`,
    {
      method: 'PUT',
      body: JSON.stringify({
        rules: rules.map((r) => ({
          expression: r.expression.trim(),
          action: r.action,
          description: r.description?.trim() || undefined,
          enabled: r.enabled ?? true,
        })),
      }),
    }
  );
  return res.result;
}

export async function listZoneFirewallAccessRules(
  env: Pick<WorkerEnv, 'fetchImpl'>,
  token: string,
  zoneId: string
) {
  const res = await cloudflareJsonRequest<unknown[]>(
    env,
    token,
    `/zones/${encodeURIComponent(zoneId)}/firewall/access_rules/rules?per_page=50`
  );
  return Array.isArray(res.result) ? res.result : [];
}

export async function createZoneFirewallAccessRule(
  env: Pick<WorkerEnv, 'fetchImpl'>,
  token: string,
  zoneId: string,
  input: {
    mode: 'block' | 'challenge' | 'whitelist' | 'js_challenge' | 'managed_challenge';
    target: 'ip' | 'ip_range' | 'country' | 'asn';
    value: string;
    notes?: string;
  }
) {
  const res = await cloudflareJsonRequest<Record<string, unknown>>(
    env,
    token,
    `/zones/${encodeURIComponent(zoneId)}/firewall/access_rules/rules`,
    {
      method: 'POST',
      body: JSON.stringify({
        mode: input.mode,
        configuration: {
          target: input.target,
          value: input.value.trim(),
        },
        notes: input.notes?.trim() || 'Managed via ClareOS Security Center',
      }),
    }
  );
  return res.result;
}

export async function deleteZoneFirewallAccessRule(
  env: Pick<WorkerEnv, 'fetchImpl'>,
  token: string,
  zoneId: string,
  ruleId: string
) {
  const res = await cloudflareJsonRequest<Record<string, unknown>>(
    env,
    token,
    `/zones/${encodeURIComponent(zoneId)}/firewall/access_rules/rules/${encodeURIComponent(ruleId)}`,
    { method: 'DELETE' }
  );
  return res.result;
}

export async function queryZoneSecurityEvents(
  env: Pick<WorkerEnv, 'fetchImpl'>,
  token: string,
  zoneId: string,
  options?: { sinceIso?: string; untilIso?: string; limit?: number }
) {
  const fetchFn = env.fetchImpl ?? globalThis.fetch.bind(globalThis);
  const untilIso = options?.untilIso ?? new Date().toISOString();
  const sinceIso = options?.sinceIso ?? new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const limit = Math.max(1, Math.min(100, options?.limit ?? 50));

  const query = `query SecurityEvents($zoneTag: string!, $since: Time!, $until: Time!, $limit: Int!) {
    viewer {
      zones(filter: { zoneTag: $zoneTag }) {
        firewallEventsAdaptive(
          filter: { datetime_geq: $since, datetime_leq: $until }
          limit: $limit
          orderBy: [datetime_DESC]
        ) {
          action
          clientCountryName
          clientIP
          clientRequestHTTPMethodName
          clientRequestPath
          datetime
          rayName
          ruleId
          source
        }
      }
    }
  }`;

  const res = await fetchFn(`${CLOUDFLARE_API_BASE}/graphql`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      query,
      variables: { zoneTag: zoneId, since: sinceIso, until: untilIso, limit },
    }),
  });

  const json = (await res.json().catch(() => null)) as {
    data?: {
      viewer?: {
        zones?: Array<{
          firewallEventsAdaptive?: Array<Record<string, unknown>>;
        }>;
      };
    };
    errors?: Array<{ message?: string }>;
  } | null;

  if (!res.ok || (json?.errors && json.errors.length > 0 && !json.data)) {
    throw new CloudflareApiException(
      json?.errors?.[0]?.message || `Security events GraphQL query failed (HTTP ${res.status})`,
      res.status
    );
  }

  return json?.data?.viewer?.zones?.[0]?.firewallEventsAdaptive ?? [];
}
