import { Hono } from 'hono';
import { authMiddleware, requirePermission } from '../security';
import { hasPermission, type AppVariables, type WorkerEnv } from '../types';

const monitoringRoutes = new Hono<{ Bindings: WorkerEnv; Variables: AppVariables }>();

monitoringRoutes.get('/api/monitoring/overview', authMiddleware(), requirePermission('monitoring.read'), async (c) => {
  const auth = c.get('auth');
  const orgId = auth.organizationId;

  const accountStats = await c.env.DB.prepare(
    `SELECT
      COUNT(*) AS total_accounts,
      SUM(CASE WHEN status = 'connected' THEN 1 ELSE 0 END) AS connected_accounts,
      SUM(CASE WHEN status != 'connected' THEN 1 ELSE 0 END) AS disconnected_accounts,
      SUM(CASE WHEN sync_status = 'error' THEN 1 ELSE 0 END) AS sync_error_accounts
     FROM cloudflare_accounts
     WHERE organization_id = ?`
  )
    .bind(orgId)
    .first<Record<string, number>>();

  const workerStats = await c.env.DB.prepare(
    `SELECT COUNT(*) AS total_workers
     FROM account_worker_inventory
     WHERE organization_id = ? AND is_deleted_remote = 0`
  )
    .bind(orgId)
    .first<{ total_workers: number }>();

  const deployStats = await c.env.DB.prepare(
    `SELECT
      COUNT(*) AS total_deployments,
      SUM(CASE WHEN status = 'Success' THEN 1 ELSE 0 END) AS successful_deployments,
      SUM(CASE WHEN status = 'Failed' THEN 1 ELSE 0 END) AS failed_deployments,
      SUM(CASE WHEN status IN ('Queued', 'Validating', 'Running', 'Retrying') THEN 1 ELSE 0 END) AS running_deployments,
      AVG(CASE WHEN duration_ms IS NOT NULL THEN duration_ms ELSE NULL END) AS avg_duration_ms
     FROM deployments
     WHERE organization_id = ?`
  )
    .bind(orgId)
    .first<Record<string, number>>();

  const attemptStats = await c.env.DB.prepare(
    `SELECT
      COUNT(*) AS total_attempts,
      SUM(CASE WHEN status = 'Retrying' THEN 1 ELSE 0 END) AS retry_attempts,
      SUM(CASE WHEN status = 'Failed' THEN 1 ELSE 0 END) AS failed_attempts
     FROM deployment_attempts
     WHERE organization_id = ?`
  )
    .bind(orgId)
    .first<Record<string, number>>();

  const projectCount = await c.env.DB.prepare(
    `SELECT COUNT(*) AS total_projects FROM worker_projects WHERE organization_id = ?`
  )
    .bind(orgId)
    .first<{ total_projects: number }>();

  return c.json({
    metrics: {
      totalAccounts: accountStats?.total_accounts ?? 0,
      connectedAccounts: accountStats?.connected_accounts ?? 0,
      disconnectedAccounts: accountStats?.disconnected_accounts ?? 0,
      syncErrorAccounts: accountStats?.sync_error_accounts ?? 0,
      totalWorkers: workerStats?.total_workers ?? 0,
      totalProjects: projectCount?.total_projects ?? 0,
      totalDeployments: deployStats?.total_deployments ?? 0,
      successfulDeployments: deployStats?.successful_deployments ?? 0,
      failedDeployments: deployStats?.failed_deployments ?? 0,
      runningDeployments: deployStats?.running_deployments ?? 0,
      avgDurationMs: Math.round(deployStats?.avg_duration_ms ?? 0),
      retryAttempts: attemptStats?.retry_attempts ?? 0,
      failedAttempts: attemptStats?.failed_attempts ?? 0,
    },
  });
});

monitoringRoutes.get('/api/monitoring/activity', authMiddleware(), requirePermission('monitoring.read'), async (c) => {
  const auth = c.get('auth');
  const orgId = auth.organizationId;

  const canReadAudit = hasPermission(auth, 'audit.read');
  const auditLogs = canReadAudit
    ? await c.env.DB.prepare(
        `SELECT l.*, u.email AS actor_email, u.full_name AS actor_name
         FROM audit_logs l
         LEFT JOIN users u ON u.id = l.actor_user_id
         WHERE l.organization_id = ?
         ORDER BY l.created_at DESC
         LIMIT 50`
      )
        .bind(orgId)
        .all<Record<string, unknown>>()
    : { results: [] as Record<string, unknown>[] };

  const deploymentErrors = await c.env.DB.prepare(
    `SELECT d.id, d.target_script_name, d.status, d.error_code, d.error_message,
            d.attempt_count, d.updated_at, a.account_name, a.cf_account_id
     FROM deployments d
     JOIN cloudflare_accounts a ON a.id = d.cloudflare_account_id
     WHERE d.organization_id = ? AND (d.status = 'Failed' OR d.status = 'Retrying')
     ORDER BY d.updated_at DESC
     LIMIT 30`
  )
    .bind(orgId)
    .all<Record<string, unknown>>();

  const syncErrors = await c.env.DB.prepare(
    `SELECT id, account_name, cf_account_id, status, sync_status, sync_error, status_message, updated_at
     FROM cloudflare_accounts
     WHERE organization_id = ? AND (sync_status = 'error' OR status IN ('error', 'expired'))
     ORDER BY updated_at DESC`
  )
    .bind(orgId)
    .all<Record<string, unknown>>();

  const recentAttempts = await c.env.DB.prepare(
    `SELECT da.*, d.target_script_name, a.account_name
     FROM deployment_attempts da
     JOIN deployments d ON d.id = da.deployment_id
     JOIN cloudflare_accounts a ON a.id = d.cloudflare_account_id
     WHERE da.organization_id = ?
     ORDER BY da.started_at DESC
     LIMIT 40`
  )
    .bind(orgId)
    .all<Record<string, unknown>>();

  return c.json({
    auditLogs: auditLogs.results.map((l) => ({
      ...l,
      details: JSON.parse(String(l.details_json || '{}')),
    })),
    deploymentErrors: deploymentErrors.results,
    syncErrors: syncErrors.results,
    recentAttempts: recentAttempts.results,
  });
});

monitoringRoutes.get('/api/monitoring/notifications', authMiddleware(), requirePermission('monitoring.read'), async (c) => {
  const auth = c.get('auth');
  const orgId = auth.organizationId;

  const [failedDeploys, unhealthyAccounts, unhealthyProxies, canaryAlerts, failedAlerts] = await Promise.all([
    c.env.DB.prepare(
      `SELECT d.id, d.target_script_name, d.status, d.error_message, d.updated_at, a.account_name
       FROM deployments d
       JOIN cloudflare_accounts a ON a.id = d.cloudflare_account_id
       WHERE d.organization_id = ? AND d.status IN ('Failed', 'Retrying')
       ORDER BY d.updated_at DESC
       LIMIT 15`
    )
      .bind(orgId)
      .all<{
        id: string;
        target_script_name: string;
        status: string;
        error_message: string | null;
        updated_at: string;
        account_name: string;
      }>(),
    c.env.DB.prepare(
      `SELECT id, account_name, status, sync_status, sync_error, status_message, token_expires_at, updated_at
       FROM cloudflare_accounts
       WHERE organization_id = ?
         AND (sync_status = 'error' OR status IN ('error', 'expired') OR token_expires_at IS NOT NULL)
       ORDER BY updated_at DESC
       LIMIT 20`
    )
      .bind(orgId)
      .all<{
        id: string;
        account_name: string;
        status: string;
        sync_status: string | null;
        sync_error: string | null;
        status_message: string | null;
        token_expires_at: string | null;
        updated_at: string;
      }>(),
    c.env.DB.prepare(
      `SELECT id, public_hostname, secondary_worker_script_name, status, health_status, last_health_error, updated_at
       FROM worker_proxy_mappings
       WHERE organization_id = ? AND (health_status = 'unhealthy' OR status = 'error')
       ORDER BY updated_at DESC
       LIMIT 10`
    )
      .bind(orgId)
      .all<{
        id: string;
        public_hostname: string;
        secondary_worker_script_name: string;
        status: string;
        health_status: string;
        last_health_error: string | null;
        updated_at: string;
      }>(),
    c.env.DB.prepare(
      `SELECT id, script_name, status, rollback_reason, updated_at
       FROM worker_canary_rollouts
       WHERE organization_id = ? AND status IN ('rolled_back', 'failed')
       ORDER BY updated_at DESC
       LIMIT 10`
    )
      .bind(orgId)
      .all<{
        id: string;
        script_name: string;
        status: string;
        rollback_reason: string | null;
        updated_at: string;
      }>(),
    c.env.DB.prepare(
      `SELECT d.id, d.title, d.event_type, d.status, d.error_message, d.created_at, w.name AS webhook_name
       FROM alert_deliveries d
       JOIN alert_webhooks w ON w.id = d.webhook_id
       WHERE d.organization_id = ? AND d.status = 'failed'
       ORDER BY d.created_at DESC
       LIMIT 10`
    )
      .bind(orgId)
      .all<{
        id: string;
        title: string;
        event_type: string;
        status: string;
        error_message: string | null;
        created_at: string;
        webhook_name: string;
      }>(),
  ]);

  const notifications: Array<{
    id: string;
    severity: 'error' | 'warning' | 'info';
    category: 'deployment' | 'account' | 'proxy' | 'canary' | 'alert';
    title: string;
    message: string;
    targetTab: string;
    timestamp: string;
  }> = [];

  for (const dep of failedDeploys.results) {
    notifications.push({
      id: `dep:${dep.id}:${dep.status}`,
      severity: dep.status === 'Failed' ? 'error' : 'warning',
      category: 'deployment',
      title: `Deployment ${dep.status}: ${dep.target_script_name}`,
      message: `${dep.account_name} · ${dep.error_message || 'Check deployment job logs for details.'}`,
      targetTab: 'deployments',
      timestamp: dep.updated_at,
    });
  }

  const nowMs = Date.now();
  const soonThresholdMs = nowMs + 24 * 60 * 60 * 1000;
  for (const acct of unhealthyAccounts.results) {
    const expMs = acct.token_expires_at ? Date.parse(acct.token_expires_at) : NaN;
    if (acct.status === 'expired' || (!Number.isNaN(expMs) && expMs <= nowMs)) {
      notifications.push({
        id: `acct-exp:${acct.id}`,
        severity: 'error',
        category: 'account',
        title: `Token Expired: ${acct.account_name}`,
        message: acct.status_message || 'Reconnect API token or OAuth session to restore deployments.',
        targetTab: 'accounts',
        timestamp: acct.updated_at,
      });
    } else if (!Number.isNaN(expMs) && expMs <= soonThresholdMs) {
      notifications.push({
        id: `acct-soon:${acct.id}`,
        severity: 'warning',
        category: 'account',
        title: `Token Expiring Soon: ${acct.account_name}`,
        message: `Credential expires at ${acct.token_expires_at}.`,
        targetTab: 'accounts',
        timestamp: acct.updated_at,
      });
    } else if (acct.sync_status === 'error' || acct.status === 'error') {
      notifications.push({
        id: `acct-err:${acct.id}:${acct.updated_at}`,
        severity: 'error',
        category: 'account',
        title: `Account Sync Issue: ${acct.account_name}`,
        message: acct.sync_error || acct.status_message || 'Failed to sync Cloudflare account inventory.',
        targetTab: 'accounts',
        timestamp: acct.updated_at,
      });
    }
  }

  for (const px of unhealthyProxies.results) {
    notifications.push({
      id: `proxy:${px.id}:${px.updated_at}`,
      severity: 'error',
      category: 'proxy',
      title: `Proxy Unhealthy: ${px.public_hostname}`,
      message: `Upstream ${px.secondary_worker_script_name} · ${px.last_health_error || 'Health probe failing.'}`,
      targetTab: 'proxy',
      timestamp: px.updated_at,
    });
  }

  for (const can of canaryAlerts.results) {
    notifications.push({
      id: `canary:${can.id}:${can.status}`,
      severity: can.status === 'failed' ? 'error' : 'warning',
      category: 'canary',
      title: `Canary ${can.status === 'rolled_back' ? 'Rolled Back' : 'Failed'}: ${can.script_name}`,
      message: can.rollback_reason || 'Traffic returned to stable Worker version.',
      targetTab: 'deployments',
      timestamp: can.updated_at,
    });
  }

  for (const alt of failedAlerts.results) {
    notifications.push({
      id: `alert:${alt.id}`,
      severity: 'warning',
      category: 'alert',
      title: `Webhook Delivery Failed: ${alt.webhook_name}`,
      message: `${alt.title} (${alt.error_message || alt.event_type})`,
      targetTab: 'monitoring',
      timestamp: alt.created_at,
    });
  }

  notifications.sort((a, b) => Date.parse(b.timestamp) - Date.parse(a.timestamp));

  return c.json({ notifications: notifications.slice(0, 30) });
});

export { monitoringRoutes };
