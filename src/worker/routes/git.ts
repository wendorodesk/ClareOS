import { Hono } from 'hono';
import { z } from 'zod';
import { validateUpstreamUrl } from '../../proxy-worker/proxy-config';
import { safeOutboundFetch } from '../../proxy-worker/upstream-fetch';
import { generateUuid, redactSecrets, sha256Hex } from '../crypto';
import {
  MAX_UPLOAD_BYTES,
  MAX_ZIP_ENTRIES,
  ZipValidationError,
  authMiddleware,
  checkRateLimit,
  getClientIp,
  getRawZipEntryName,
  inferModuleContentType,
  loadAndValidateZipArchive,
  readSafeZipEntry,
  recordAuditLog,
  requirePermission,
  requireRole,
  requireVerifiedEmail,
  sanitizeModulePath,
} from '../security';
import {
  createGitTrigger,
  executeGitTriggerDeployment,
  listGitDeliveries,
  listGitTriggers,
  processGithubWebhook,
  updateGitTrigger,
  type GitTriggerRow,
} from '../services/git-deploy';
import type { AppVariables, D1PreparedStatementLike, WorkerEnv } from '../types';

const gitRoutes = new Hono<{ Bindings: WorkerEnv; Variables: AppVariables }>();
const MAX_WEBHOOK_BYTES = 2 * 1024 * 1024;
const MAX_IMPORT_FILES = Math.min(MAX_ZIP_ENTRIES, 200);

class ArchiveLimitExceededError extends Error {
  public readonly status = 413;
  constructor(message: string) {
    super(message);
    this.name = 'ArchiveLimitExceededError';
  }
}

async function readResponseBytesWithLimit(res: Response, maxBytes: number): Promise<Uint8Array> {
  const declaredLen = Number(res.headers.get('content-length') || 0);
  if (Number.isFinite(declaredLen) && declaredLen > maxBytes) {
    try {
      await res.body?.cancel();
    } catch {
      // ignore stream cancel error
    }
    throw new ArchiveLimitExceededError(`Repository archive exceeds ${maxBytes} byte limit`);
  }

  if (res.body && typeof res.body.getReader === 'function') {
    const reader = res.body.getReader();
    const chunks: Uint8Array[] = [];
    let totalBytes = 0;
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (!value) continue;
        totalBytes += value.byteLength;
        if (totalBytes > maxBytes) {
          await reader.cancel('Archive exceeds maximum allowed size').catch(() => undefined);
          throw new ArchiveLimitExceededError(`Repository archive exceeds ${maxBytes} byte limit`);
        }
        chunks.push(value);
      }
    } finally {
      reader.releaseLock();
    }
    const merged = new Uint8Array(totalBytes);
    let offset = 0;
    for (const chunk of chunks) {
      merged.set(chunk, offset);
      offset += chunk.byteLength;
    }
    return merged;
  }

  const buf = await res.arrayBuffer();
  if (buf.byteLength > maxBytes) {
    throw new ArchiveLimitExceededError(`Repository archive exceeds ${maxBytes} byte limit`);
  }
  return new Uint8Array(buf);
}

function isSafeRepoFullName(repo: string): boolean {
  const parts = repo.split('/');
  if (parts.length !== 2) return false;
  return parts.every((seg) => seg.length > 0 && seg !== '.' && seg !== '..' && !seg.startsWith('.'));
}

function normalizeSafeSubdirPrefix(rawSubdir: string | undefined): string {
  if (!rawSubdir || !rawSubdir.trim()) return '';
  if (rawSubdir.includes('\0')) {
    throw new Error('Invalid subdir path');
  }
  const normalized = rawSubdir.replace(/\\/g, '/').replace(/^\/+|\/+$/g, '').trim();
  if (!normalized) return '';
  const segments = normalized.split('/').filter(Boolean);
  for (const seg of segments) {
    if (seg === '.' || seg === '..') {
      throw new Error('Subdir cannot contain path traversal segments');
    }
  }
  return `${segments.join('/')}/`;
}

const createTriggerSchema = z.object({
  projectId: z.string().uuid(),
  repoFullName: z
    .string()
    .min(3)
    .max(200)
    .regex(/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/, 'Repository must be in owner/repo format'),
  branchPattern: z.string().min(1).max(160).default('main'),
  environmentName: z.string().min(1).max(60).default('production'),
  deployMode: z.enum(['create-new', 'update-existing']).default('update-existing'),
  targetAccountIds: z.array(z.string().uuid()).min(1).max(200),
  scriptNameOverride: z
    .string()
    .max(63)
    .regex(/^[a-z0-9-]+$/)
    .nullable()
    .optional(),
  webhookSecret: z.string().min(8).max(256).optional(),
});

const patchTriggerSchema = z.object({
  enabled: z.boolean().optional(),
  branchPattern: z.string().min(1).max(160).optional(),
  environmentName: z.string().min(1).max(60).optional(),
  deployMode: z.enum(['create-new', 'update-existing']).optional(),
  targetAccountIds: z.array(z.string().uuid()).min(1).max(200).optional(),
  scriptNameOverride: z
    .string()
    .max(63)
    .regex(/^[a-z0-9-]+$/)
    .nullable()
    .optional(),
  rotateSecret: z.boolean().optional(),
});

// Public GitHub Webhook Receiver (authenticated via webhook_token + HMAC-SHA256 X-Hub-Signature-256)
gitRoutes.post('/api/webhooks/git/:token', async (c) => {
  const webhookToken = c.req.param('token') || '';
  const ip = getClientIp(c);

  const [tokRl, ipRl] = await Promise.all([
    checkRateLimit(c.env, `git_webhook_tok:${webhookToken}`, 60, 60),
    checkRateLimit(c.env, `git_webhook_ip:${ip}`, 120, 60),
  ]);
  if (tokRl.unavailable || ipRl.unavailable) {
    return c.json({ error: 'Rate limiting service is temporarily unavailable' }, 503);
  }
  if (!tokRl.allowed || !ipRl.allowed) {
    return c.json({ error: 'Too many webhook requests' }, 429);
  }

  const contentLength = Number(c.req.header('content-length') || 0);
  if (Number.isFinite(contentLength) && contentLength > MAX_WEBHOOK_BYTES) {
    return c.json({ error: `Webhook payload exceeds maximum size (${MAX_WEBHOOK_BYTES} bytes)` }, 413);
  }
  const rawBody = await c.req.text();
  if (new TextEncoder().encode(rawBody).length > MAX_WEBHOOK_BYTES) {
    return c.json({ error: `Webhook payload exceeds maximum size (${MAX_WEBHOOK_BYTES} bytes)` }, 413);
  }
  const signatureHeader = c.req.header('X-Hub-Signature-256') || c.req.header('x-hub-signature-256');
  const eventType = (c.req.header('X-GitHub-Event') || c.req.header('x-github-event') || '').trim();
  const deliveryId = c.req.header('X-GitHub-Delivery') || c.req.header('x-github-delivery');

  if (!eventType) {
    return c.json({ error: 'Missing X-GitHub-Event header' }, 400);
  }

  const result = await processGithubWebhook(c.env, {
    webhookToken,
    rawBody,
    signatureHeader,
    eventType,
    deliveryId,
  });

  return c.json(result.body, result.httpStatus as 200 | 202 | 400 | 401 | 403 | 404 | 413);
});

gitRoutes.get('/api/git/triggers', authMiddleware(), requirePermission('projects.read'), async (c) => {
  const auth = c.get('auth');
  const [triggers, deliveries] = await Promise.all([
    listGitTriggers(c.env, auth.organizationId),
    listGitDeliveries(c.env, auth.organizationId),
  ]);
  const ghClientId = c.env.GITHUB_INTEGRATION_CLIENT_ID || process.env.GITHUB_INTEGRATION_CLIENT_ID;
  const ghClientSecret = c.env.GITHUB_INTEGRATION_CLIENT_SECRET || process.env.GITHUB_INTEGRATION_CLIENT_SECRET;
  return c.json({
    triggers,
    deliveries,
    githubIntegrationConfigured: Boolean(ghClientId && ghClientSecret),
  });
});

// Domain B: Import source files from a GitHub repository into a Worker Project
gitRoutes.post('/api/git/import-repo', authMiddleware(), requireVerifiedEmail('sensitive'), requirePermission('projects.write'), async (c) => {
  const auth = c.get('auth');
  const body = await c.req.json().catch(() => null);
  const parsed = z
    .object({
      projectId: z.string().uuid(),
      repoFullName: z
        .string()
        .min(3)
        .max(200)
        .regex(/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/),
      ref: z.string().min(1).max(120).optional().default('main'),
      subdir: z.string().max(160).optional(),
      githubToken: z.string().max(512).optional(),
    })
    .safeParse(body);

  if (!parsed.success || !isSafeRepoFullName(parsed.data.repoFullName)) {
    return c.json({ error: 'Invalid GitHub repository import payload' }, 400);
  }

  const project = await c.env.DB.prepare(
    `SELECT id, name FROM worker_projects WHERE id = ? AND organization_id = ?`
  )
    .bind(parsed.data.projectId, auth.organizationId)
    .first<{ id: string; name: string }>();

  if (!project) {
    return c.json({ error: 'Worker project not found' }, 404);
  }

  const baseHeaders: Record<string, string> = {
    'User-Agent': 'ClareOS-Control-Plane',
    Accept: 'application/vnd.github+json',
  };
  if (parsed.data.githubToken?.trim()) {
    baseHeaders.Authorization = `Bearer ${parsed.data.githubToken.trim()}`;
  }

  const archiveUrl = `https://api.github.com/repos/${parsed.data.repoFullName}/zipball/${encodeURIComponent(
    parsed.data.ref
  )}`;

  const isAllowedGithubArchiveHost = (hostname: string) =>
    hostname === 'github.com' ||
    hostname === 'api.github.com' ||
    hostname === 'codeload.github.com' ||
    hostname.endsWith('.github.com') ||
    hostname.endsWith('.githubusercontent.com');

  try {
    const { response: res } = await safeOutboundFetch(archiveUrl, {
      method: 'GET',
      headers: baseHeaders,
      timeoutMs: 15000,
      allowRedirects: true,
      maxRedirects: 3,
      fetchImpl: c.env.fetchImpl,
      dnsLookup: c.env.dnsLookup,
      validateUrl: (rawUrl) => {
        const check = validateUpstreamUrl(rawUrl, { allowCustomHttpsOrigin: true });
        if (!check.valid || !check.hostname || !isAllowedGithubArchiveHost(check.hostname)) {
          return {
            valid: false,
            error: 'Blocked unsafe or non-GitHub archive download URL or redirect target',
          };
        }
        return check;
      },
      stripHeadersOnCrossOriginRedirect: ['authorization', 'cookie', 'x-api-key'],
    });

    if (!res.ok) {
      return c.json(
        {
          error: `GitHub returned HTTP ${res.status}. Ensure the repository "${parsed.data.repoFullName}" and branch "${parsed.data.ref}" exist (or provide a GitHub token for private repositories).`,
        },
        res.status === 404 ? 404 : 400
      );
    }

    let subdirPrefix = '';
    try {
      subdirPrefix = normalizeSafeSubdirPrefix(parsed.data.subdir);
    } catch (err) {
      return c.json({ error: err instanceof Error ? err.message : 'Invalid subdir' }, 400);
    }

    const buf = await readResponseBytesWithLimit(res, MAX_UPLOAD_BYTES);
    const zip = await loadAndValidateZipArchive(buf);
    const supportedExtensions = ['.ts', '.tsx', '.js', '.mjs', '.cjs', '.json', '.html', '.css', '.sql', '.toml'];
    const now = new Date().toISOString();
    const stagedFiles: Array<{
      cleanPath: string;
      mime: string;
      sizeBytes: number;
      contentText: string;
      checksum: string;
      r2Key: string;
    }> = [];
    let totalBytes = 0;

    for (const [entryName, entry] of Object.entries(zip.files)) {
      if (entry.dir) continue;
      const rawEntryName = getRawZipEntryName(entry, entryName);
      const normalizedRaw = rawEntryName.replace(/\\/g, '/');
      if (
        normalizedRaw.includes('\0') ||
        normalizedRaw.startsWith('/') ||
        /^[a-zA-Z]:/.test(normalizedRaw) ||
        normalizedRaw.split('/').some((seg) => seg === '..')
      ) {
        continue;
      }
      // GitHub zipball prefixes all paths with "<owner>-<repo>-<sha>/"
      const firstSlash = normalizedRaw.indexOf('/');
      const strippedRoot = firstSlash >= 0 ? normalizedRaw.slice(firstSlash + 1) : normalizedRaw;
      if (!strippedRoot) continue;
      if (subdirPrefix && !strippedRoot.startsWith(subdirPrefix)) continue;

      const relativePath = subdirPrefix ? strippedRoot.slice(subdirPrefix.length) : strippedRoot;
      if (!relativePath || relativePath.startsWith('node_modules/') || relativePath.startsWith('.git/')) continue;
      if (!supportedExtensions.some((ext) => relativePath.toLowerCase().endsWith(ext))) continue;

      let cleanPath: string;
      try {
        cleanPath = sanitizeModulePath(relativePath);
      } catch {
        continue;
      }

      if (stagedFiles.length >= MAX_IMPORT_FILES) {
        return c.json(
          { error: `Repository exceeds maximum of ${MAX_IMPORT_FILES} supported files per project import` },
          413
        );
      }

      const { text: contentText, byteLength: sizeBytes } = await readSafeZipEntry(
        entry,
        cleanPath,
        MAX_UPLOAD_BYTES - totalBytes
      );
      totalBytes += sizeBytes;

      const r2Key = `orgs/${auth.organizationId}/projects/${project.id}/files/${cleanPath}`;
      const mime = inferModuleContentType(cleanPath);
      const checksum = sha256Hex(contentText);

      stagedFiles.push({ cleanPath, mime, sizeBytes, contentText, checksum, r2Key });
    }

    if (stagedFiles.length === 0) {
      return c.json({ error: 'No supported Worker source files (.ts, .js, .json, etc.) found in repository path' }, 400);
    }

    const existingRows = await c.env.DB.prepare(
      `SELECT id, file_path FROM project_files WHERE project_id = ? AND organization_id = ?`
    )
      .bind(project.id, auth.organizationId)
      .all<{ id: string; file_path: string }>();
    const existingByPath = new Map(existingRows.results.map((r) => [r.file_path, r.id]));

    for (const file of stagedFiles) {
      await c.env.SOURCE_BUCKET.put(file.r2Key, file.contentText, {
        httpMetadata: { contentType: file.mime },
      });
    }

    const statements: D1PreparedStatementLike[] = [];
    for (const file of stagedFiles) {
      const existingId = existingByPath.get(file.cleanPath);
      if (existingId) {
        statements.push(
          c.env.DB.prepare(
            `UPDATE project_files SET content_type = ?, size_bytes = ?, checksum_sha256 = ?, content_text = ?, r2_key = ?, updated_at = ? WHERE id = ?`
          ).bind(file.mime, file.sizeBytes, file.checksum, file.contentText, file.r2Key, now, existingId)
        );
      } else {
        statements.push(
          c.env.DB.prepare(
            `INSERT INTO project_files (id, organization_id, project_id, file_path, content_type, size_bytes, checksum_sha256, content_text, r2_key, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
          ).bind(
            generateUuid(),
            auth.organizationId,
            project.id,
            file.cleanPath,
            file.mime,
            file.sizeBytes,
            file.checksum,
            file.contentText,
            file.r2Key,
            now,
            now
          )
        );
      }
    }
    statements.push(
      c.env.DB.prepare(`UPDATE worker_projects SET updated_at = ? WHERE id = ?`).bind(now, project.id)
    );
    await c.env.DB.batch(statements);

    const importedFiles = stagedFiles.map((f) => ({ filePath: f.cleanPath, sizeBytes: f.sizeBytes }));

    await recordAuditLog(c.env, {
      organizationId: auth.organizationId,
      actorUserId: auth.userId,
      action: 'project.github_imported',
      resourceType: 'worker_project',
      resourceId: project.id,
      status: 'success',
      ipAddress: getClientIp(c),
      details: { repo: parsed.data.repoFullName, ref: parsed.data.ref, fileCount: importedFiles.length },
    });

    return c.json({ importedCount: importedFiles.length, files: importedFiles }, 201);
  } catch (err) {
    if (err instanceof ArchiveLimitExceededError || err instanceof ZipValidationError) {
      return c.json({ error: err.message }, err.status);
    }
    return c.json({ error: redactSecrets(err instanceof Error ? err.message : 'GitHub import failed') }, 400);
  }
});

gitRoutes.post('/api/git/triggers', authMiddleware(), requireVerifiedEmail('sensitive'), requirePermission('projects.write'), async (c) => {
  const auth = c.get('auth');
  const body = await c.req.json().catch(() => null);
  const parsed = createTriggerSchema.safeParse(body);
  if (!parsed.success || !isSafeRepoFullName(parsed.data.repoFullName)) {
    return c.json({ error: 'Invalid Git trigger configuration' }, 400);
  }

  try {
    const created = await createGitTrigger(c.env, {
      organizationId: auth.organizationId,
      userId: auth.userId,
      ...parsed.data,
    });

    await recordAuditLog(c.env, {
      organizationId: auth.organizationId,
      actorUserId: auth.userId,
      action: 'git_trigger.created',
      resourceType: 'project_git_trigger',
      resourceId: created.trigger?.id,
      status: 'success',
      ipAddress: getClientIp(c),
      details: { repo: parsed.data.repoFullName, branch: parsed.data.branchPattern },
    });

    return c.json(created, 201);
  } catch (err) {
    return c.json({ error: redactSecrets(err instanceof Error ? err.message : 'Failed to create Git trigger') }, 400);
  }
});

gitRoutes.patch('/api/git/triggers/:id', authMiddleware(), requireVerifiedEmail('sensitive'), requirePermission('projects.write'), async (c) => {
  const auth = c.get('auth');
  const id = c.req.param('id') || '';
  const body = await c.req.json().catch(() => null);
  const parsed = patchTriggerSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: 'Invalid trigger update payload', issues: parsed.error.flatten() }, 400);
  }

  try {
    const updated = await updateGitTrigger(c.env, {
      organizationId: auth.organizationId,
      triggerId: id,
      ...parsed.data,
    });

    await recordAuditLog(c.env, {
      organizationId: auth.organizationId,
      actorUserId: auth.userId,
      action: 'git_trigger.updated',
      resourceType: 'project_git_trigger',
      resourceId: id,
      status: 'success',
      ipAddress: getClientIp(c),
      details: { rotatedSecret: Boolean(parsed.data.rotateSecret), enabled: parsed.data.enabled },
    });

    return c.json(updated);
  } catch (err) {
    return c.json({ error: redactSecrets(err instanceof Error ? err.message : 'Failed to update Git trigger') }, 400);
  }
});

gitRoutes.post('/api/git/triggers/:id/test', authMiddleware(), requireVerifiedEmail('sensitive'), requirePermission('projects.write'), async (c) => {
  const auth = c.get('auth');
  const id = c.req.param('id');
  const trigger = await c.env.DB.prepare(
    `SELECT * FROM project_git_triggers WHERE id = ? AND organization_id = ?`
  )
    .bind(id, auth.organizationId)
    .first<GitTriggerRow>();

  if (!trigger) {
    return c.json({ error: 'Git trigger not found' }, 404);
  }

  const branch = trigger.branch_pattern.split(',')[0]?.trim().replace(/\*/g, 'main') || 'main';
  const result = await executeGitTriggerDeployment(c.env, trigger, {
    deliveryId: `manual-${Date.now()}`,
    eventType: 'manual_test',
    branch,
    commitSha: 'manual-dispatch',
    commitMessage: 'Manual test trigger from ClareOS dashboard',
    pusher: auth.email,
    overrideUserId: auth.userId,
  });

  return c.json(result.body, result.httpStatus as 200 | 202 | 400 | 404);
});

gitRoutes.delete('/api/git/triggers/:id', authMiddleware(), requireVerifiedEmail('sensitive'), requirePermission('projects.write'), requireRole('org_admin'), async (c) => {
  const auth = c.get('auth');
  const id = c.req.param('id') || '';
  const res = await c.env.DB.prepare(
    `DELETE FROM project_git_triggers WHERE id = ? AND organization_id = ?`
  )
    .bind(id, auth.organizationId)
    .run();

  if (!res.meta?.changes) {
    return c.json({ error: 'Git trigger not found' }, 404);
  }

  await recordAuditLog(c.env, {
    organizationId: auth.organizationId,
    actorUserId: auth.userId,
    action: 'git_trigger.deleted',
    resourceType: 'project_git_trigger',
    resourceId: id,
    status: 'success',
    ipAddress: getClientIp(c),
  });

  return c.json({ success: true });
});

export { gitRoutes };
