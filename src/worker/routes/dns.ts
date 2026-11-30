import { Hono } from 'hono';
import { z } from 'zod';
import {
  auditCloudflareAction,
  CloudflareApiException,
  createDnsRecord,
  createZone,
  deleteDnsRecord,
  exportDnsBindZone,
  importDnsBindZone,
  listDnsRecords,
  listZones,
  redactSecrets,
  resolveOrgCloudflareAccount,
  SUPPORTED_DNS_RECORD_TYPES,
  updateDnsRecord,
} from '../../integrations/cloudflare';
import { isDisallowedIpAddress } from '../../proxy-worker/proxy-config';
import { generateUuid } from '../crypto';
import { authMiddleware, getClientIp, requirePermission, requireVerifiedEmail } from '../security';
import type { AppVariables, WorkerEnv } from '../types';

const dnsRoutes = new Hono<{ Bindings: WorkerEnv; Variables: AppVariables }>();

const dnsRecordSchema = z.object({
  type: z.enum(SUPPORTED_DNS_RECORD_TYPES),
  name: z.string().min(1).max(255),
  content: z.string().min(1).max(4096),
  ttl: z.number().int().min(1).max(86400).optional(),
  proxied: z.boolean().optional(),
  priority: z.number().int().min(0).max(65535).optional(),
  comment: z.string().max(300).optional(),
});

function handleDnsError(c: { json: (body: unknown, status?: number) => Response }, err: unknown, fallback: string) {
  if (err instanceof CloudflareApiException) {
    const status = err.status >= 400 && err.status < 600 ? err.status : 400;
    return c.json({ error: redactSecrets(err.message), rayId: err.rayId, cfCode: err.cfCode }, status);
  }
  return c.json({ error: redactSecrets(err instanceof Error ? err.message : fallback) }, 400);
}

function assertPublicIpForRecordIfNeeded(type: string, content: string, proxied?: boolean) {
  if ((type === 'A' || type === 'AAAA') && isDisallowedIpAddress(content.trim())) {
    if (proxied !== false) {
      throw new CloudflareApiException(
        `${type} record cannot target a private, loopback, or link-local IP address.`,
        400
      );
    }
  }
}

dnsRoutes.get('/api/dns/:accountId/zones', authMiddleware(), requirePermission('resources.read'), async (c) => {
  const auth = c.get('auth');
  const accountId = c.req.param('accountId') || '';
  try {
    const ctx = await resolveOrgCloudflareAccount(c.env, auth.organizationId, accountId);
    const zones = await listZones(c.env, ctx.token, ctx.cfAccountId);
    return c.json({
      account: { id: ctx.id, accountName: ctx.accountName, cfAccountId: ctx.cfAccountId },
      zones,
    });
  } catch (err) {
    return handleDnsError(c, err, 'Failed to list DNS zones');
  }
});

dnsRoutes.post('/api/dns/:accountId/zones', authMiddleware(), requireVerifiedEmail('sensitive'), requirePermission('resources.write'), async (c) => {
  const auth = c.get('auth');
  const accountId = c.req.param('accountId') || '';
  const body = await c.req.json().catch(() => null);
  const parsed = z
    .object({
      domainName: z.string().min(3).max(253),
      jumpStart: z.boolean().optional().default(false),
    })
    .safeParse(body);

  if (!parsed.success) {
    return c.json({ error: 'Invalid domain name payload', issues: parsed.error.flatten() }, 400);
  }

  try {
    const ctx = await resolveOrgCloudflareAccount(c.env, auth.organizationId, accountId);
    const zone = await createZone(c.env, ctx.token, ctx.cfAccountId, parsed.data.domainName, parsed.data.jumpStart);
    if (!zone || typeof zone !== 'object') {
      throw new CloudflareApiException('Cloudflare returned an empty DNS zone payload', 502);
    }
    const zoneId = String((zone as { id?: unknown }).id || '');
    const zoneName = String((zone as { name?: unknown }).name || parsed.data.domainName);
    const nowIso = new Date().toISOString();

    if (zoneId) {
      await c.env.DB.prepare(
        `INSERT INTO cloudflare_resources (
          id, organization_id, cloudflare_account_id, resource_type, resource_id, resource_name,
          environment_name, managed_by_clareos, metadata_json, created_at, updated_at
        ) VALUES (?, ?, ?, 'zone', ?, ?, 'production', 1, ?, ?, ?)
        ON CONFLICT(organization_id, cloudflare_account_id, resource_type, resource_id) DO UPDATE SET
          resource_name = excluded.resource_name,
          metadata_json = excluded.metadata_json,
          updated_at = excluded.updated_at`
      )
        .bind(generateUuid(), auth.organizationId, ctx.id, zoneId, zoneName, JSON.stringify(zone), nowIso, nowIso)
        .run()
        .catch(() => undefined);
    }

    await auditCloudflareAction(c.env, {
      organizationId: auth.organizationId,
      actorUserId: auth.userId,
      action: 'dns.zone.created',
      resourceType: 'dns_zone',
      resourceId: zoneId || zoneName,
      status: 'success',
      ipAddress: getClientIp(c),
      details: { accountId, domainName: zoneName },
    });

    return c.json({ zone }, 201);
  } catch (err) {
    return handleDnsError(c, err, 'Failed to create DNS zone');
  }
});

dnsRoutes.get('/api/dns/:accountId/zones/:zoneId/records', authMiddleware(), requirePermission('resources.read'), async (c) => {
  const auth = c.get('auth');
  const { accountId, zoneId } = c.req.param();
  const name = (c.req.query('name') || '').trim() || undefined;
  const type = (c.req.query('type') || '').trim() || undefined;
  try {
    const ctx = await resolveOrgCloudflareAccount(c.env, auth.organizationId, accountId);
    const records = await listDnsRecords(c.env, ctx.token, zoneId, { name, type });
    return c.json({ records, supportedTypes: SUPPORTED_DNS_RECORD_TYPES });
  } catch (err) {
    return handleDnsError(c, err, 'Failed to list DNS records');
  }
});

dnsRoutes.post('/api/dns/:accountId/zones/:zoneId/records', authMiddleware(), requireVerifiedEmail('sensitive'), requirePermission('resources.write'), async (c) => {
  const auth = c.get('auth');
  const { accountId, zoneId } = c.req.param();
  const body = await c.req.json().catch(() => null);
  const parsed = dnsRecordSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: 'Invalid DNS record payload', issues: parsed.error.flatten() }, 400);
  }

  try {
    assertPublicIpForRecordIfNeeded(parsed.data.type, parsed.data.content, parsed.data.proxied ?? true);
    const ctx = await resolveOrgCloudflareAccount(c.env, auth.organizationId, accountId);
    const record = await createDnsRecord(c.env, ctx.token, zoneId, parsed.data);
    await auditCloudflareAction(c.env, {
      organizationId: auth.organizationId,
      actorUserId: auth.userId,
      action: 'dns.record.created',
      resourceType: 'dns_record',
      resourceId: String((record as { id?: unknown }).id || parsed.data.name),
      status: 'success',
      ipAddress: getClientIp(c),
      details: { accountId, zoneId, type: parsed.data.type, name: parsed.data.name },
    });
    return c.json({ record }, 201);
  } catch (err) {
    return handleDnsError(c, err, 'Failed to create DNS record');
  }
});

dnsRoutes.put('/api/dns/:accountId/zones/:zoneId/records/:recordId', authMiddleware(), requireVerifiedEmail('sensitive'), requirePermission('resources.write'), async (c) => {
  const auth = c.get('auth');
  const { accountId, zoneId, recordId } = c.req.param();
  const body = await c.req.json().catch(() => null);
  const parsed = dnsRecordSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: 'Invalid DNS record payload', issues: parsed.error.flatten() }, 400);
  }

  try {
    assertPublicIpForRecordIfNeeded(parsed.data.type, parsed.data.content, parsed.data.proxied ?? true);
    const ctx = await resolveOrgCloudflareAccount(c.env, auth.organizationId, accountId);
    const record = await updateDnsRecord(c.env, ctx.token, zoneId, recordId, parsed.data);
    await auditCloudflareAction(c.env, {
      organizationId: auth.organizationId,
      actorUserId: auth.userId,
      action: 'dns.record.updated',
      resourceType: 'dns_record',
      resourceId: recordId,
      status: 'success',
      ipAddress: getClientIp(c),
      details: { accountId, zoneId, type: parsed.data.type, name: parsed.data.name },
    });
    return c.json({ record });
  } catch (err) {
    return handleDnsError(c, err, 'Failed to update DNS record');
  }
});

dnsRoutes.delete('/api/dns/:accountId/zones/:zoneId/records/:recordId', authMiddleware(), requireVerifiedEmail('sensitive'), requirePermission('resources.destructive'), async (c) => {
  const auth = c.get('auth');
  const { accountId, zoneId, recordId } = c.req.param();
  const body = await c.req.json().catch(() => null);
  const confirmed = body?.confirm === true || c.req.query('confirm') === 'true';
  if (!confirmed) {
    return c.json({ error: 'Deleting a DNS record requires explicit confirmation (confirm: true).' }, 400);
  }

  try {
    const ctx = await resolveOrgCloudflareAccount(c.env, auth.organizationId, accountId);
    const result = await deleteDnsRecord(c.env, ctx.token, zoneId, recordId);
    await auditCloudflareAction(c.env, {
      organizationId: auth.organizationId,
      actorUserId: auth.userId,
      action: 'dns.record.deleted',
      resourceType: 'dns_record',
      resourceId: recordId,
      status: 'success',
      ipAddress: getClientIp(c),
      details: { accountId, zoneId },
    });
    return c.json({ success: true, result });
  } catch (err) {
    return handleDnsError(c, err, 'Failed to delete DNS record');
  }
});

dnsRoutes.get('/api/dns/:accountId/zones/:zoneId/export', authMiddleware(), requirePermission('resources.read'), async (c) => {
  const auth = c.get('auth');
  const { accountId, zoneId } = c.req.param();
  try {
    const ctx = await resolveOrgCloudflareAccount(c.env, auth.organizationId, accountId);
    const bindContent = await exportDnsBindZone(c.env, ctx.token, zoneId);
    return c.json({ zoneId, bindContent });
  } catch (err) {
    return handleDnsError(c, err, 'Failed to export DNS BIND zone');
  }
});

dnsRoutes.post('/api/dns/:accountId/zones/:zoneId/import', authMiddleware(), requireVerifiedEmail('sensitive'), requirePermission('resources.write'), async (c) => {
  const auth = c.get('auth');
  const { accountId, zoneId } = c.req.param();
  const body = await c.req.json().catch(() => null);
  const parsed = z
    .object({
      bindContent: z.string().min(1).max(512 * 1024).optional(),
      bindZoneContent: z.string().min(1).max(512 * 1024).optional(),
      proxied: z.boolean().optional().default(false),
    })
    .safeParse(body);

  const rawBind = parsed.success ? parsed.data.bindContent ?? parsed.data.bindZoneContent : undefined;
  if (!parsed.success || !rawBind) {
    return c.json({ error: 'BIND zone file content is required', issues: parsed.success ? undefined : parsed.error.flatten() }, 400);
  }

  try {
    const ctx = await resolveOrgCloudflareAccount(c.env, auth.organizationId, accountId);
    const result = await importDnsBindZone(c.env, ctx.token, zoneId, rawBind, parsed.data.proxied);
    await auditCloudflareAction(c.env, {
      organizationId: auth.organizationId,
      actorUserId: auth.userId,
      action: 'dns.zone.bind_imported',
      resourceType: 'dns_zone',
      resourceId: zoneId,
      status: 'success',
      ipAddress: getClientIp(c),
      details: { accountId, proxied: parsed.data.proxied },
    });
    return c.json({ result });
  } catch (err) {
    return handleDnsError(c, err, 'Failed to import DNS BIND zone');
  }
});

export { dnsRoutes };
