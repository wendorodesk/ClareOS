import type { WorkerEnv } from '../../../worker/types';
import { createCloudflareSdk, cloudflareJsonRequest, collectPaginated } from '../client';
import { CloudflareApiException, normalizeCloudflareError } from '../errors';

export async function listWorkersAiModels(
  env: Pick<WorkerEnv, 'fetchImpl'>,
  token: string,
  accountId: string,
  options?: { search?: string; task?: string }
) {
  const qs = new URLSearchParams({ per_page: '40' });
  if (options?.search) qs.set('search', options.search);
  if (options?.task) qs.set('task', options.task);

  const res = await cloudflareJsonRequest<Array<Record<string, unknown>>>(
    env,
    token,
    `/accounts/${encodeURIComponent(accountId)}/ai/models/search?${qs.toString()}`
  );
  return Array.isArray(res.result) ? res.result : [];
}

export async function runWorkersAiInference(
  env: Pick<WorkerEnv, 'fetchImpl'>,
  token: string,
  accountId: string,
  modelName: string,
  input: Record<string, unknown>
) {
  const cleanModel = modelName.trim();
  if (!cleanModel || !cleanModel.startsWith('@') || cleanModel.includes('..')) {
    throw new CloudflareApiException('Invalid Workers AI model identifier.', 400);
  }
  const encodedPath = cleanModel
    .split('/')
    .map((segment) => encodeURIComponent(segment))
    .join('/');

  const res = await cloudflareJsonRequest<Record<string, unknown>>(
    env,
    token,
    `/accounts/${encodeURIComponent(accountId)}/ai/run/${encodedPath}`,
    {
      method: 'POST',
      body: JSON.stringify(input),
    }
  );
  return res.result;
}

export async function listAiGateways(env: Pick<WorkerEnv, 'fetchImpl'>, token: string, accountId: string) {
  try {
    const sdk = createCloudflareSdk(token, env);
    return await collectPaginated(sdk.aiGateway.list({ account_id: accountId }));
  } catch (err) {
    try {
      const res = await cloudflareJsonRequest<unknown[]>(
        env,
        token,
        `/accounts/${encodeURIComponent(accountId)}/ai-gateway/gateways`
      );
      return Array.isArray(res.result) ? res.result : [];
    } catch {
      throw normalizeCloudflareError(err, 'Failed to list AI Gateways');
    }
  }
}

export async function createAiGateway(
  env: Pick<WorkerEnv, 'fetchImpl'>,
  token: string,
  accountId: string,
  input: {
    id: string;
    collectLogs?: boolean;
    cacheInvalidateOnUpdate?: boolean;
    cacheTtl?: number;
    rateLimitingInterval?: number;
    rateLimitingLimit?: number;
  }
) {
  const gatewayId = input.id.trim().toLowerCase();
  if (!/^[a-z0-9][a-z0-9-]{1,62}$/.test(gatewayId)) {
    throw new CloudflareApiException('AI Gateway ID must contain lowercase letters, numbers, and hyphens only.', 400);
  }

  try {
    const sdk = createCloudflareSdk(token, env);
    return await sdk.aiGateway.create({
      account_id: accountId,
      id: gatewayId,
      collect_logs: input.collectLogs ?? true,
      cache_invalidate_on_update: input.cacheInvalidateOnUpdate ?? true,
      cache_ttl: input.cacheTtl ?? 0,
      rate_limiting_interval: input.rateLimitingInterval ?? 0,
      rate_limiting_limit: input.rateLimitingLimit ?? 0,
      rate_limiting_technique: 'fixed',
    });
  } catch (err) {
    try {
      const res = await cloudflareJsonRequest<Record<string, unknown>>(
        env,
        token,
        `/accounts/${encodeURIComponent(accountId)}/ai-gateway/gateways`,
        {
          method: 'POST',
          body: JSON.stringify({
            id: gatewayId,
            collect_logs: input.collectLogs ?? true,
            cache_invalidate_on_update: input.cacheInvalidateOnUpdate ?? true,
            cache_ttl: input.cacheTtl ?? 0,
            rate_limiting_interval: input.rateLimitingInterval ?? 0,
            rate_limiting_limit: input.rateLimitingLimit ?? 0,
          }),
        }
      );
      return res.result;
    } catch {
      throw normalizeCloudflareError(err, 'Failed to create AI Gateway');
    }
  }
}

export async function deleteAiGateway(
  env: Pick<WorkerEnv, 'fetchImpl'>,
  token: string,
  accountId: string,
  gatewayId: string
) {
  const res = await cloudflareJsonRequest<Record<string, unknown>>(
    env,
    token,
    `/accounts/${encodeURIComponent(accountId)}/ai-gateway/gateways/${encodeURIComponent(gatewayId)}`,
    { method: 'DELETE' }
  );
  return res.result;
}

export async function listAiGatewayLogs(
  env: Pick<WorkerEnv, 'fetchImpl'>,
  token: string,
  accountId: string,
  gatewayId: string
) {
  const res = await cloudflareJsonRequest<unknown[]>(
    env,
    token,
    `/accounts/${encodeURIComponent(accountId)}/ai-gateway/gateways/${encodeURIComponent(gatewayId)}/logs?per_page=50`
  );
  return Array.isArray(res.result) ? res.result : [];
}
