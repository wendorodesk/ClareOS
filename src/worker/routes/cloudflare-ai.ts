import { Hono } from 'hono';
import { z } from 'zod';
import {
  auditCloudflareAction,
  CloudflareApiException,
  createAiGateway,
  deleteAiGateway,
  listAiGatewayLogs,
  listAiGateways,
  listWorkersAiModels,
  redactSecrets,
  resolveOrgCloudflareAccount,
  runWorkersAiInference,
} from '../../integrations/cloudflare';
import { authMiddleware, checkRateLimit, getClientIp, requirePermission, requireVerifiedEmail } from '../security';
import type { AppVariables, WorkerEnv } from '../types';

const cloudflareAiRoutes = new Hono<{ Bindings: WorkerEnv; Variables: AppVariables }>();

function handleAiError(c: { json: (body: unknown, status?: number) => Response }, err: unknown, fallback: string) {
  if (err instanceof CloudflareApiException) {
    const status = err.status >= 400 && err.status < 600 ? err.status : 400;
    return c.json({ error: redactSecrets(err.message), rayId: err.rayId, cfCode: err.cfCode }, status);
  }
  return c.json({ error: redactSecrets(err instanceof Error ? err.message : fallback) }, 400);
}

cloudflareAiRoutes.get('/api/ai/cloudflare/:accountId/models', authMiddleware(), requirePermission('ai.use'), async (c) => {
  const auth = c.get('auth');
  const accountId = c.req.param('accountId') || '';
  const search = (c.req.query('search') || '').trim() || undefined;
  const task = (c.req.query('task') || '').trim() || undefined;
  try {
    const ctx = await resolveOrgCloudflareAccount(c.env, auth.organizationId, accountId);
    const models = await listWorkersAiModels(c.env, ctx.token, ctx.cfAccountId, { search, task });
    return c.json({ models });
  } catch (err) {
    return handleAiError(c, err, 'Failed to load Workers AI model catalog');
  }
});

cloudflareAiRoutes.post('/api/ai/cloudflare/:accountId/run', authMiddleware(), requireVerifiedEmail('sensitive'), requirePermission('ai.use'), async (c) => {
  const auth = c.get('auth');
  const accountId = c.req.param('accountId') || '';

  const rl = await checkRateLimit(c.env, `cf-ai:${auth.organizationId}:${auth.userId}`, 25, 60);
  if (rl.unavailable) {
    return c.json({ error: 'Rate limiting service is temporarily unavailable.' }, 503);
  }
  if (!rl.allowed) {
    return c.json({ error: 'Workers AI test rate limit exceeded. Wait a minute and retry.' }, 429);
  }

  const org = await c.env.DB.prepare(`SELECT ai_enabled FROM organizations WHERE id = ?`)
    .bind(auth.organizationId)
    .first<{ ai_enabled?: number }>();

  if (!org || Number(org.ai_enabled ?? 1) !== 1) {
    return c.json({ error: 'AI features are disabled by organization policy.' }, 403);
  }

  const body = await c.req.json().catch(() => null);
  const parsed = z
    .object({
      model: z.string().min(3).max(160),
      input: z.record(z.string(), z.unknown()),
    })
    .safeParse(body);

  if (!parsed.success) {
    return c.json({ error: 'Invalid Workers AI inference payload', issues: parsed.error.flatten() }, 400);
  }

  const reqLimit = Math.max(1, Number(c.env.AI_DAILY_ORG_REQUEST_LIMIT || 200));
  const charLimit = Math.max(100, Number(c.env.AI_DAILY_ORG_CHAR_LIMIT || 500_000));
  const payloadChars = Math.max(1, JSON.stringify(parsed.data.input).length);
  const dayUtc = new Date().toISOString().slice(0, 10);
  const nowIso = new Date().toISOString();

  const quotaOk = await c.env.DB.prepare(
    `INSERT INTO ai_usage_daily (organization_id, day_utc, request_count, char_count, updated_at)
     VALUES (?, ?, 1, ?, ?)
     ON CONFLICT(organization_id, day_utc) DO UPDATE SET
       request_count = ai_usage_daily.request_count + 1,
       char_count = ai_usage_daily.char_count + excluded.char_count,
       updated_at = excluded.updated_at
     WHERE ai_usage_daily.request_count < ?
       AND ai_usage_daily.char_count + excluded.char_count <= ?
     RETURNING request_count, char_count`
  )
    .bind(auth.organizationId, dayUtc, payloadChars, nowIso, reqLimit, charLimit)
    .first<{ request_count: number; char_count: number }>();

  if (!quotaOk) {
    return c.json({ error: 'Organization daily AI usage quota exceeded.' }, 429);
  }

  try {
    const ctx = await resolveOrgCloudflareAccount(c.env, auth.organizationId, accountId);
    const result = await runWorkersAiInference(c.env, ctx.token, ctx.cfAccountId, parsed.data.model, parsed.data.input);
    await auditCloudflareAction(c.env, {
      organizationId: auth.organizationId,
      actorUserId: auth.userId,
      action: 'ai.workers_ai.run',
      resourceType: 'workers_ai_model',
      resourceId: parsed.data.model,
      status: 'success',
      ipAddress: getClientIp(c),
      details: { accountId, inputChars: payloadChars },
    });
    return c.json({ model: parsed.data.model, result });
  } catch (err) {
    return handleAiError(c, err, 'Workers AI inference failed');
  }
});

cloudflareAiRoutes.get('/api/ai/cloudflare/:accountId/gateways', authMiddleware(), requirePermission('ai.use'), async (c) => {
  const auth = c.get('auth');
  const accountId = c.req.param('accountId') || '';
  try {
    const ctx = await resolveOrgCloudflareAccount(c.env, auth.organizationId, accountId);
    const gateways = await listAiGateways(c.env, ctx.token, ctx.cfAccountId);
    return c.json({ gateways });
  } catch (err) {
    return handleAiError(c, err, 'Failed to list AI Gateways');
  }
});

cloudflareAiRoutes.post('/api/ai/cloudflare/:accountId/gateways', authMiddleware(), requireVerifiedEmail('sensitive'), requirePermission('resources.write'), async (c) => {
  const auth = c.get('auth');
  const accountId = c.req.param('accountId') || '';
  const body = await c.req.json().catch(() => null);
  const parsed = z
    .object({
      id: z.string().min(2).max(63),
      collectLogs: z.boolean().optional(),
      cacheInvalidateOnUpdate: z.boolean().optional(),
      cacheTtl: z.number().int().min(0).max(2592000).optional(),
      rateLimitingInterval: z.number().int().min(0).max(86400).optional(),
      rateLimitingLimit: z.number().int().min(0).max(100000).optional(),
    })
    .safeParse(body);

  if (!parsed.success) {
    return c.json({ error: 'Invalid AI Gateway payload', issues: parsed.error.flatten() }, 400);
  }

  try {
    const ctx = await resolveOrgCloudflareAccount(c.env, auth.organizationId, accountId);
    const gateway = await createAiGateway(c.env, ctx.token, ctx.cfAccountId, parsed.data);
    await auditCloudflareAction(c.env, {
      organizationId: auth.organizationId,
      actorUserId: auth.userId,
      action: 'ai.gateway.created',
      resourceType: 'ai_gateway',
      resourceId: parsed.data.id,
      status: 'success',
      ipAddress: getClientIp(c),
      details: { accountId },
    });
    return c.json({ gateway }, 201);
  } catch (err) {
    return handleAiError(c, err, 'Failed to create AI Gateway');
  }
});

cloudflareAiRoutes.delete('/api/ai/cloudflare/:accountId/gateways/:gatewayId', authMiddleware(), requireVerifiedEmail('sensitive'), requirePermission('resources.destructive'), async (c) => {
  const auth = c.get('auth');
  const { accountId, gatewayId } = c.req.param();
  const body = await c.req.json().catch(() => null);
  const confirmed = body?.confirm === true || c.req.query('confirm') === 'true';
  if (!confirmed) {
    return c.json({ error: 'Deleting an AI Gateway requires explicit confirmation (confirm: true).' }, 400);
  }

  try {
    const ctx = await resolveOrgCloudflareAccount(c.env, auth.organizationId, accountId);
    await deleteAiGateway(c.env, ctx.token, ctx.cfAccountId, gatewayId);
    await auditCloudflareAction(c.env, {
      organizationId: auth.organizationId,
      actorUserId: auth.userId,
      action: 'ai.gateway.deleted',
      resourceType: 'ai_gateway',
      resourceId: gatewayId,
      status: 'success',
      ipAddress: getClientIp(c),
      details: { accountId },
    });
    return c.json({ success: true });
  } catch (err) {
    return handleAiError(c, err, 'Failed to delete AI Gateway');
  }
});

cloudflareAiRoutes.get('/api/ai/cloudflare/:accountId/gateways/:gatewayId/logs', authMiddleware(), requirePermission('ai.use'), async (c) => {
  const auth = c.get('auth');
  const { accountId, gatewayId } = c.req.param();
  try {
    const ctx = await resolveOrgCloudflareAccount(c.env, auth.organizationId, accountId);
    const logs = await listAiGatewayLogs(c.env, ctx.token, ctx.cfAccountId, gatewayId);
    return c.json({ logs });
  } catch (err) {
    return handleAiError(c, err, 'Failed to load AI Gateway logs');
  }
});

export { cloudflareAiRoutes };
