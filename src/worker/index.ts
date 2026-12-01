import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { redactSecrets } from './crypto';
import { accountRoutes } from './routes/accounts';
import { aiRoutes } from './routes/ai';
import { authRoutes } from './routes/auth';
import { canaryRoutes } from './routes/canary';
import { cloudflareIntegrationsRoutes } from './routes/cloudflare-integrations';
import { deploymentRoutes } from './routes/deployments';
import { gitRoutes } from './routes/git';
import { monitoringRoutes } from './routes/monitoring';
import { observabilityRoutes } from './routes/observability';
import { projectRoutes } from './routes/projects';
import { proxyRoutes } from './routes/proxy';
import { resourceRoutes } from './routes/resources';
import { workerRoutes } from './routes/workers';
import {
  processDeploymentJob,
  recoverExpiredDeploymentLeases,
  recoverPendingDeploymentOutbox,
} from './services/deployment-engine';
import { syncAllConnectedAccounts } from './services/inventory';
import { cleanupExpiredAuthRecords, cleanupExpiredOperationalRecords } from './services/auth-cleanup';
import { ensureAutoEncryptionKey, isProductionRuntime } from './security';
import { applySecurityHeadersToHonoContext } from './security-headers';
import { getAllowedHosts, isHostAllowed, resolveRequestTransport } from './trusted-proxy';
import type { AppVariables, DeployQueueMessage, WorkerEnv } from './types';

function parseAllowedCorsOrigins(env: Partial<WorkerEnv> | undefined): Set<string> {
  const procVal = typeof process !== 'undefined' ? process.env?.ALLOWED_CORS_ORIGINS : undefined;
  const raw = env?.ALLOWED_CORS_ORIGINS || procVal || '';
  const origins = new Set<string>();
  for (const part of raw.split(',')) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    try {
      origins.add(new URL(trimmed).origin);
    } catch {
      // Ignore malformed origin entries
    }
  }
  return origins;
}

export function createWorkerApp() {
  const app = new Hono<{ Bindings: WorkerEnv; Variables: AppVariables }>();

  // Strict CORS (same-origin, configured APP_URL / ALLOWED_CORS_ORIGINS, and dev-only localhost)
  app.use(
    '/api/*',
    cors({
      origin: (origin, c) => {
        if (!origin) return origin;
        try {
          if (origin === new URL(c.req.url).origin) {
            return origin;
          }
        } catch {
          // ignore malformed req url
        }
        const procAppUrl = typeof process !== 'undefined' ? process.env?.APP_URL : undefined;
        const appUrl = c.env?.APP_URL || procAppUrl;
        if (appUrl) {
          try {
            if (origin === new URL(appUrl).origin) return origin;
          } catch {
            // ignore malformed APP_URL
          }
        }
        if (parseAllowedCorsOrigins(c.env).has(origin)) {
          return origin;
        }
        if (!isProductionRuntime(c.env)) {
          try {
            const parsedOrigin = new URL(origin);
            if (parsedOrigin.hostname === 'localhost' || parsedOrigin.hostname === '127.0.0.1') {
              return origin;
            }
          } catch {
            return '';
          }
        }
        return '';
      },
      allowMethods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
      allowHeaders: ['Content-Type', 'Authorization', 'X-CSRF-Token', 'X-Requested-With'],
      credentials: true,
      maxAge: 86400,
    })
  );

  // Ensure ALLOWED_HOSTS validation, fail-closed encryption key initialization, & consistent browser security headers
  app.use('*', async (c, next) => {
    if (c.env && getAllowedHosts(c.env).length > 0) {
      const transport = resolveRequestTransport({
        request: c.req.raw,
        url: c.req.url,
        headers: c.req.raw.headers,
        env: c.env,
      });
      if (!isHostAllowed(transport.host, c.env)) {
        applySecurityHeadersToHonoContext(c, { isApiOrDynamic: true });
        return c.json({ error: 'Host not permitted by ALLOWED_HOSTS policy' }, 403);
      }
    }
    if (c.env) {
      try {
        await ensureAutoEncryptionKey(c.env);
      } catch (err) {
        applySecurityHeadersToHonoContext(c, { isApiOrDynamic: true });
        if (c.req.path.startsWith('/api/auth/')) {
          c.header('Cache-Control', 'no-store');
        }
        const safeMsg = redactSecrets(err instanceof Error ? err.message : 'Encryption configuration error');
        return c.json({ error: safeMsg }, 503);
      }
    }
    await next();
    applySecurityHeadersToHonoContext(c, { isApiOrDynamic: true });
    if (c.req.path.startsWith('/api/auth/') && !c.res.headers.has('Cache-Control')) {
      c.header('Cache-Control', 'no-store');
    }
  });

  app.get('/api/health', (c) => {
    return c.json({ ok: true, service: 'clareos', timestamp: new Date().toISOString() });
  });

  app.route('/', authRoutes);
  app.route('/', accountRoutes);
  app.route('/', cloudflareIntegrationsRoutes);
  app.route('/', workerRoutes);
  app.route('/', projectRoutes);
  app.route('/', deploymentRoutes);
  app.route('/', monitoringRoutes);
  app.route('/', proxyRoutes);
  app.route('/', resourceRoutes);
  app.route('/', gitRoutes);
  app.route('/', canaryRoutes);
  app.route('/', observabilityRoutes);
  app.route('/', aiRoutes);

  app.onError((err, c) => {
    const safeMsg = redactSecrets(err.message || 'Internal server error');
    console.error('[ClareOS API Error]', safeMsg);
    applySecurityHeadersToHonoContext(c, { isApiOrDynamic: true });
    return c.json({ error: safeMsg }, 500);
  });

  return app;
}

export async function handleQueueBatch(
  batch: { messages: Array<{ body: DeployQueueMessage; ack?: () => void; retry?: () => void }> },
  env: WorkerEnv
): Promise<void> {
  await ensureAutoEncryptionKey(env);
  const maxConcurrency = Math.max(1, Math.min(20, Number(env.DEPLOY_MAX_CONCURRENCY || '5')));

  for (let i = 0; i < batch.messages.length; i += maxConcurrency) {
    const slice = batch.messages.slice(i, i + maxConcurrency);
    await Promise.all(
      slice.map(async (msg) => {
        try {
          if (msg.body?.type === 'deploy_worker') {
            await processDeploymentJob(env, msg.body);
          }
          msg.ack?.();
        } catch (err) {
          console.error('[Queue Consumer Error]', redactSecrets(err instanceof Error ? err.message : String(err)));
          msg.retry?.();
        }
      })
    );
  }
}

export async function handleScheduledSync(env: WorkerEnv): Promise<void> {
  await ensureAutoEncryptionKey(env);
  try {
    await syncAllConnectedAccounts(env);
  } catch (err) {
    console.error(
      '[Scheduled Account Sync Error]',
      redactSecrets(err instanceof Error ? err.message : String(err))
    );
  }
  try {
    await cleanupExpiredAuthRecords(env);
  } catch (err) {
    console.error(
      '[Scheduled Auth Cleanup Error]',
      redactSecrets(err instanceof Error ? err.message : String(err))
    );
  }
  try {
    await cleanupExpiredOperationalRecords(env);
  } catch (err) {
    console.error(
      '[Scheduled Operational Cleanup Error]',
      redactSecrets(err instanceof Error ? err.message : String(err))
    );
  }
  try {
    await recoverExpiredDeploymentLeases(env);
  } catch (err) {
    console.error(
      '[Scheduled Lease Recovery Error]',
      redactSecrets(err instanceof Error ? err.message : String(err))
    );
  }
  try {
    await recoverPendingDeploymentOutbox(env);
  } catch (err) {
    console.error(
      '[Scheduled Outbox Recovery Error]',
      redactSecrets(err instanceof Error ? err.message : String(err))
    );
  }
}
