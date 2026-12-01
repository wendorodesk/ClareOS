import { Hono } from 'hono';
import { z } from 'zod';
import {
  auditCloudflareAction,
  CloudflareApiException,
  createAccessApplication,
  createAccessPolicy,
  createTurnstileWidget,
  createZoneFirewallAccessRule,
  deleteAccessApplication,
  deleteTurnstileWidget,
  deleteZoneFirewallAccessRule,
  getZoneWafCustomRuleset,
  listAccessApplications,
  listAccessIdentityProviders,
  listAccessPolicies,
  listAccountRulesets,
  listTurnstileWidgets,
  listZoneFirewallAccessRules,
  listZoneRulesets,
  normalizeAccessTeamDomain,
  queryZoneSecurityEvents,
  redactSecrets,
  resolveOrgCloudflareAccount,
  updateZoneWafCustomRuleset,
} from '../../integrations/cloudflare';
import { generateUuid } from '../crypto';
import { authMiddleware, getClientIp, requirePermission, requireVerifiedEmail } from '../security';
import type { AppVariables, WorkerEnv } from '../types';

const securityCenterRoutes = new Hono<{ Bindings: WorkerEnv; Variables: AppVariables }>();

function handleSecError(c: { json: (body: unknown, status?: number) => Response }, err: unknown, fallback: string) {
  if (err instanceof CloudflareApiException) {
    const status = err.status >= 400 && err.status < 600 ? err.status : 400;
    return c.json({ error: redactSecrets(err.message), rayId: err.rayId, cfCode: err.cfCode }, status);
  }
  return c.json({ error: redactSecrets(err instanceof Error ? err.message : fallback) }, 400);
}

// --- WAF Custom Rulesets ---

securityCenterRoutes.get('/api/security/:accountId/waf/rulesets', authMiddleware(), requirePermission('security.manage'), async (c) => {
  const auth = c.get('auth');
  const accountId = c.req.param('accountId') || '';
  const zoneId = (c.req.query('zoneId') || '').trim() || undefined;
  try {
    const ctx = await resolveOrgCloudflareAccount(c.env, auth.organizationId, accountId);
    const [accountRulesets, zoneRulesets, customRuleset] = await Promise.all([
      listAccountRulesets(c.env, ctx.token, ctx.cfAccountId).catch(() => []),
      zoneId ? listZoneRulesets(c.env, ctx.token, zoneId).catch(() => []) : Promise.resolve([]),
      zoneId ? getZoneWafCustomRuleset(c.env, ctx.token, zoneId).catch(() => null) : Promise.resolve(null),
    ]);
    return c.json({ accountRulesets, zoneRulesets, customRuleset });
  } catch (err) {
    return handleSecError(c, err, 'Failed to load WAF rulesets');
  }
});

securityCenterRoutes.put('/api/security/:accountId/waf/zones/:zoneId/custom-rules', authMiddleware(), requireVerifiedEmail('sensitive'), requirePermission('security.manage'), async (c) => {
  const auth = c.get('auth');
  const { accountId, zoneId } = c.req.param();
  const body = await c.req.json().catch(() => null);
  const parsed = z
    .object({
      confirm: z.literal(true),
      rules: z
        .array(
          z.object({
            expression: z.string().min(3).max(4000),
            action: z.enum(['block', 'managed_challenge', 'js_challenge', 'challenge', 'log', 'skip']),
            description: z.string().max(240).optional(),
            enabled: z.boolean().optional(),
          })
        )
        .max(100),
    })
    .safeParse(body);

  if (!parsed.success) {
    return c.json({ error: 'WAF policy updates require confirm: true and valid rule definitions', issues: parsed.error.flatten() }, 400);
  }

  try {
    const ctx = await resolveOrgCloudflareAccount(c.env, auth.organizationId, accountId);
    const ruleset = await updateZoneWafCustomRuleset(c.env, ctx.token, zoneId, parsed.data.rules);
    await auditCloudflareAction(c.env, {
      organizationId: auth.organizationId,
      actorUserId: auth.userId,
      action: 'security.waf.custom_ruleset_updated',
      resourceType: 'waf_ruleset',
      resourceId: zoneId,
      status: 'success',
      ipAddress: getClientIp(c),
      details: { accountId, ruleCount: parsed.data.rules.length },
    });
    return c.json({ ruleset });
  } catch (err) {
    return handleSecError(c, err, 'Failed to update WAF custom ruleset');
  }
});

// --- Zone IP Firewall Access Rules ---

securityCenterRoutes.get('/api/security/:accountId/firewall/zones/:zoneId/rules', authMiddleware(), requirePermission('security.manage'), async (c) => {
  const auth = c.get('auth');
  const { accountId, zoneId } = c.req.param();
  try {
    const ctx = await resolveOrgCloudflareAccount(c.env, auth.organizationId, accountId);
    const rules = await listZoneFirewallAccessRules(c.env, ctx.token, zoneId);
    return c.json({ rules });
  } catch (err) {
    return handleSecError(c, err, 'Failed to list firewall access rules');
  }
});

securityCenterRoutes.post('/api/security/:accountId/firewall/zones/:zoneId/rules', authMiddleware(), requireVerifiedEmail('sensitive'), requirePermission('security.manage'), async (c) => {
  const auth = c.get('auth');
  const { accountId, zoneId } = c.req.param();
  const body = await c.req.json().catch(() => null);
  const parsed = z
    .object({
      mode: z.enum(['block', 'challenge', 'whitelist', 'js_challenge', 'managed_challenge']),
      target: z.enum(['ip', 'ip_range', 'country', 'asn']),
      value: z.string().min(2).max(120),
      notes: z.string().max(240).optional(),
    })
    .safeParse(body);

  if (!parsed.success) {
    return c.json({ error: 'Invalid firewall access rule payload', issues: parsed.error.flatten() }, 400);
  }

  try {
    const ctx = await resolveOrgCloudflareAccount(c.env, auth.organizationId, accountId);
    const rule = await createZoneFirewallAccessRule(c.env, ctx.token, zoneId, parsed.data);
    await auditCloudflareAction(c.env, {
      organizationId: auth.organizationId,
      actorUserId: auth.userId,
      action: 'security.firewall.rule_created',
      resourceType: 'firewall_rule',
      resourceId: String((rule as { id?: unknown }).id || parsed.data.value),
      status: 'success',
      ipAddress: getClientIp(c),
      details: { accountId, zoneId, mode: parsed.data.mode, target: parsed.data.target, value: parsed.data.value },
    });
    return c.json({ rule }, 201);
  } catch (err) {
    return handleSecError(c, err, 'Failed to create firewall access rule');
  }
});

securityCenterRoutes.delete('/api/security/:accountId/firewall/zones/:zoneId/rules/:ruleId', authMiddleware(), requireVerifiedEmail('sensitive'), requirePermission('security.manage'), async (c) => {
  const auth = c.get('auth');
  const { accountId, zoneId, ruleId } = c.req.param();
  const body = await c.req.json().catch(() => null);
  const confirmed = body?.confirm === true || c.req.query('confirm') === 'true';
  if (!confirmed) {
    return c.json({ error: 'Deleting a firewall rule requires explicit confirmation (confirm: true).' }, 400);
  }

  try {
    const ctx = await resolveOrgCloudflareAccount(c.env, auth.organizationId, accountId);
    const result = await deleteZoneFirewallAccessRule(c.env, ctx.token, zoneId, ruleId);
    await auditCloudflareAction(c.env, {
      organizationId: auth.organizationId,
      actorUserId: auth.userId,
      action: 'security.firewall.rule_deleted',
      resourceType: 'firewall_rule',
      resourceId: ruleId,
      status: 'success',
      ipAddress: getClientIp(c),
      details: { accountId, zoneId },
    });
    return c.json({ success: true, result });
  } catch (err) {
    return handleSecError(c, err, 'Failed to delete firewall access rule');
  }
});

// --- Zone Security Events (GraphQL) ---

securityCenterRoutes.get('/api/security/:accountId/events/zones/:zoneId', authMiddleware(), requirePermission('security.manage'), async (c) => {
  const auth = c.get('auth');
  const { accountId, zoneId } = c.req.param();
  const limit = Math.min(100, Math.max(1, Number(c.req.query('limit') || 50)));
  const hours = Math.min(168, Math.max(1, Number(c.req.query('hours') || 24)));
  const untilIso = new Date().toISOString();
  const sinceIso = new Date(Date.now() - hours * 60 * 60 * 1000).toISOString();

  try {
    const ctx = await resolveOrgCloudflareAccount(c.env, auth.organizationId, accountId);
    const events = await queryZoneSecurityEvents(c.env, ctx.token, zoneId, { sinceIso, untilIso, limit });
    return c.json({ events, sinceIso, untilIso });
  } catch (err) {
    return handleSecError(c, err, 'Failed to query security events');
  }
});

// --- Organization Cloudflare Access (Zero Trust) Policy Config ---

securityCenterRoutes.get('/api/security/access-config', authMiddleware(), requirePermission('security.manage'), async (c) => {
  const auth = c.get('auth');
  const row = await c.env.DB.prepare(
    `SELECT team_domain, audience_tag, enabled, enforce_admin_routes, auto_provision_users, updated_at
     FROM cloudflare_access_configs WHERE organization_id = ?`
  )
    .bind(auth.organizationId)
    .first<{
      team_domain: string;
      audience_tag: string;
      enabled: number;
      enforce_admin_routes: number;
      auto_provision_users: number;
      updated_at: string;
    }>();

  return c.json({
    config: row
      ? {
          teamDomain: row.team_domain,
          audienceTag: row.audience_tag,
          enabled: row.enabled === 1,
          enforceAdminRoutes: row.enforce_admin_routes === 1,
          autoProvisionUsers: row.auto_provision_users === 1,
          updatedAt: row.updated_at,
        }
      : {
          teamDomain: '',
          audienceTag: '',
          enabled: false,
          enforceAdminRoutes: false,
          autoProvisionUsers: false,
          updatedAt: null,
        },
  });
});

securityCenterRoutes.put('/api/security/access-config', authMiddleware(), requireVerifiedEmail('sensitive'), requirePermission('security.manage'), async (c) => {
  const auth = c.get('auth');
  const body = await c.req.json().catch(() => null);
  const parsed = z
    .object({
      teamDomain: z.string().min(3).max(200),
      audienceTag: z.string().min(8).max(200),
      enabled: z.boolean().default(true),
      enforceAdminRoutes: z.boolean().default(false),
      autoProvisionUsers: z.boolean().default(false),
    })
    .safeParse(body);

  if (!parsed.success) {
    return c.json({ error: 'Invalid Cloudflare Access configuration payload', issues: parsed.error.flatten() }, 400);
  }

  try {
    const normalizedDomain = normalizeAccessTeamDomain(parsed.data.teamDomain);
    const nowIso = new Date().toISOString();

    await c.env.DB.prepare(
      `INSERT INTO cloudflare_access_configs (
        id, organization_id, team_domain, audience_tag, enabled, enforce_admin_routes,
        auto_provision_users, created_by, updated_by, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(organization_id) DO UPDATE SET
        team_domain = excluded.team_domain,
        audience_tag = excluded.audience_tag,
        enabled = excluded.enabled,
        enforce_admin_routes = excluded.enforce_admin_routes,
        auto_provision_users = excluded.auto_provision_users,
        updated_by = excluded.updated_by,
        updated_at = excluded.updated_at`
    )
      .bind(
        generateUuid(),
        auth.organizationId,
        normalizedDomain,
        parsed.data.audienceTag.trim(),
        parsed.data.enabled ? 1 : 0,
        parsed.data.enforceAdminRoutes ? 1 : 0,
        parsed.data.autoProvisionUsers ? 1 : 0,
        auth.userId,
        auth.userId,
        nowIso,
        nowIso
      )
      .run();

    await auditCloudflareAction(c.env, {
      organizationId: auth.organizationId,
      actorUserId: auth.userId,
      action: 'security.access_config.updated',
      resourceType: 'cloudflare_access_config',
      resourceId: auth.organizationId,
      status: 'success',
      ipAddress: getClientIp(c),
      details: { teamDomain: normalizedDomain, enabled: parsed.data.enabled },
    });

    return c.json({
      config: {
        teamDomain: normalizedDomain,
        audienceTag: parsed.data.audienceTag.trim(),
        enabled: parsed.data.enabled,
        enforceAdminRoutes: parsed.data.enforceAdminRoutes,
        autoProvisionUsers: parsed.data.autoProvisionUsers,
        updatedAt: nowIso,
      },
    });
  } catch (err) {
    return handleSecError(c, err, 'Failed to save Cloudflare Access configuration');
  }
});

// --- Zero Trust Access Applications, Policies & Identity Providers ---

securityCenterRoutes.get('/api/security/:accountId/access/apps', authMiddleware(), requirePermission('security.manage'), async (c) => {
  const auth = c.get('auth');
  const accountId = c.req.param('accountId') || '';
  try {
    const ctx = await resolveOrgCloudflareAccount(c.env, auth.organizationId, accountId);
    const [applications, identityProviders] = await Promise.all([
      listAccessApplications(c.env, ctx.token, ctx.cfAccountId).catch(() => []),
      listAccessIdentityProviders(c.env, ctx.token, ctx.cfAccountId).catch(() => []),
    ]);
    return c.json({ applications, identityProviders });
  } catch (err) {
    return handleSecError(c, err, 'Failed to list Cloudflare Access applications');
  }
});

securityCenterRoutes.post('/api/security/:accountId/access/apps', authMiddleware(), requireVerifiedEmail('sensitive'), requirePermission('security.manage'), async (c) => {
  const auth = c.get('auth');
  const accountId = c.req.param('accountId') || '';
  const body = await c.req.json().catch(() => null);
  const parsed = z
    .object({
      name: z.string().min(2).max(120),
      domain: z.string().min(3).max(255),
      type: z.enum(['self_hosted', 'saas', 'ssh', 'vnc', 'app_launcher', 'warp', 'biso', 'bookmark', 'dash_sso']).optional(),
      sessionDuration: z.string().max(32).optional(),
      allowedIdps: z.array(z.string()).max(20).optional(),
    })
    .safeParse(body);

  if (!parsed.success) {
    return c.json({ error: 'Invalid Access application payload', issues: parsed.error.flatten() }, 400);
  }

  try {
    const ctx = await resolveOrgCloudflareAccount(c.env, auth.organizationId, accountId);
    const application = await createAccessApplication(c.env, ctx.token, ctx.cfAccountId, parsed.data);
    await auditCloudflareAction(c.env, {
      organizationId: auth.organizationId,
      actorUserId: auth.userId,
      action: 'security.access_app.created',
      resourceType: 'access_application',
      resourceId: String((application as { id?: unknown }).id || parsed.data.domain),
      status: 'success',
      ipAddress: getClientIp(c),
      details: { accountId, name: parsed.data.name, domain: parsed.data.domain },
    });
    return c.json({ application }, 201);
  } catch (err) {
    return handleSecError(c, err, 'Failed to create Access application');
  }
});

securityCenterRoutes.delete('/api/security/:accountId/access/apps/:appId', authMiddleware(), requireVerifiedEmail('sensitive'), requirePermission('security.manage'), async (c) => {
  const auth = c.get('auth');
  const { accountId, appId } = c.req.param();
  const body = await c.req.json().catch(() => null);
  const confirmed = body?.confirm === true || c.req.query('confirm') === 'true';
  if (!confirmed) {
    return c.json({ error: 'Deleting an Access application requires explicit confirmation (confirm: true).' }, 400);
  }

  try {
    const ctx = await resolveOrgCloudflareAccount(c.env, auth.organizationId, accountId);
    await deleteAccessApplication(c.env, ctx.token, ctx.cfAccountId, appId);
    await auditCloudflareAction(c.env, {
      organizationId: auth.organizationId,
      actorUserId: auth.userId,
      action: 'security.access_app.deleted',
      resourceType: 'access_application',
      resourceId: appId,
      status: 'success',
      ipAddress: getClientIp(c),
      details: { accountId },
    });
    return c.json({ success: true });
  } catch (err) {
    return handleSecError(c, err, 'Failed to delete Access application');
  }
});

securityCenterRoutes.get('/api/security/:accountId/access/apps/:appId/policies', authMiddleware(), requirePermission('security.manage'), async (c) => {
  const auth = c.get('auth');
  const { accountId, appId } = c.req.param();
  try {
    const ctx = await resolveOrgCloudflareAccount(c.env, auth.organizationId, accountId);
    const policies = await listAccessPolicies(c.env, ctx.token, ctx.cfAccountId, appId);
    return c.json({ policies });
  } catch (err) {
    return handleSecError(c, err, 'Failed to list Access policies');
  }
});

securityCenterRoutes.post('/api/security/:accountId/access/apps/:appId/policies', authMiddleware(), requireVerifiedEmail('sensitive'), requirePermission('security.manage'), async (c) => {
  const auth = c.get('auth');
  const { accountId, appId } = c.req.param();
  const body = await c.req.json().catch(() => null);
  const parsed = z
    .object({
      name: z.string().min(2).max(120),
      decision: z.enum(['allow', 'deny', 'non_identity', 'bypass']),
      include: z.array(z.record(z.string(), z.unknown())).min(1),
      exclude: z.array(z.record(z.string(), z.unknown())).optional(),
      require: z.array(z.record(z.string(), z.unknown())).optional(),
      precedence: z.number().int().min(1).max(1000).optional(),
    })
    .safeParse(body);

  if (!parsed.success) {
    return c.json({ error: 'Invalid Access policy payload', issues: parsed.error.flatten() }, 400);
  }

  try {
    const ctx = await resolveOrgCloudflareAccount(c.env, auth.organizationId, accountId);
    const policy = await createAccessPolicy(c.env, ctx.token, ctx.cfAccountId, appId, parsed.data);
    await auditCloudflareAction(c.env, {
      organizationId: auth.organizationId,
      actorUserId: auth.userId,
      action: 'security.access_policy.created',
      resourceType: 'access_policy',
      resourceId: String((policy as { id?: unknown }).id || appId),
      status: 'success',
      ipAddress: getClientIp(c),
      details: { accountId, appId, decision: parsed.data.decision },
    });
    return c.json({ policy }, 201);
  } catch (err) {
    return handleSecError(c, err, 'Failed to create Access policy');
  }
});

// --- Turnstile Widget Management ---

securityCenterRoutes.get('/api/security/:accountId/turnstile/widgets', authMiddleware(), requirePermission('security.manage'), async (c) => {
  const auth = c.get('auth');
  const accountId = c.req.param('accountId') || '';
  try {
    const ctx = await resolveOrgCloudflareAccount(c.env, auth.organizationId, accountId);
    const widgets = await listTurnstileWidgets(c.env, ctx.token, ctx.cfAccountId);
    return c.json({ widgets });
  } catch (err) {
    return handleSecError(c, err, 'Failed to list Turnstile widgets');
  }
});

securityCenterRoutes.post('/api/security/:accountId/turnstile/widgets', authMiddleware(), requireVerifiedEmail('sensitive'), requirePermission('security.manage'), async (c) => {
  const auth = c.get('auth');
  const accountId = c.req.param('accountId') || '';
  const body = await c.req.json().catch(() => null);
  const parsed = z
    .object({
      name: z.string().min(2).max(120),
      domains: z.array(z.string().min(3).max(255)).min(1).max(20),
      mode: z.enum(['non-interactive', 'invisible', 'managed']).default('managed'),
    })
    .safeParse(body);

  if (!parsed.success) {
    return c.json({ error: 'Invalid Turnstile widget payload', issues: parsed.error.flatten() }, 400);
  }

  try {
    const ctx = await resolveOrgCloudflareAccount(c.env, auth.organizationId, accountId);
    const widget = await createTurnstileWidget(c.env, ctx.token, ctx.cfAccountId, parsed.data);
    await auditCloudflareAction(c.env, {
      organizationId: auth.organizationId,
      actorUserId: auth.userId,
      action: 'security.turnstile_widget.created',
      resourceType: 'turnstile_widget',
      resourceId: String((widget as { sitekey?: unknown }).sitekey || parsed.data.name),
      status: 'success',
      ipAddress: getClientIp(c),
      details: { accountId, name: parsed.data.name, mode: parsed.data.mode },
    });
    return c.json({ widget }, 201);
  } catch (err) {
    return handleSecError(c, err, 'Failed to create Turnstile widget');
  }
});

securityCenterRoutes.delete('/api/security/:accountId/turnstile/widgets/:sitekey', authMiddleware(), requireVerifiedEmail('sensitive'), requirePermission('security.manage'), async (c) => {
  const auth = c.get('auth');
  const { accountId, sitekey } = c.req.param();
  const body = await c.req.json().catch(() => null);
  const confirmed = body?.confirm === true || c.req.query('confirm') === 'true';
  if (!confirmed) {
    return c.json({ error: 'Deleting a Turnstile widget requires explicit confirmation (confirm: true).' }, 400);
  }

  try {
    const ctx = await resolveOrgCloudflareAccount(c.env, auth.organizationId, accountId);
    await deleteTurnstileWidget(c.env, ctx.token, ctx.cfAccountId, sitekey);
    await auditCloudflareAction(c.env, {
      organizationId: auth.organizationId,
      actorUserId: auth.userId,
      action: 'security.turnstile_widget.deleted',
      resourceType: 'turnstile_widget',
      resourceId: sitekey,
      status: 'success',
      ipAddress: getClientIp(c),
      details: { accountId },
    });
    return c.json({ success: true });
  } catch (err) {
    return handleSecError(c, err, 'Failed to delete Turnstile widget');
  }
});

export { securityCenterRoutes };
