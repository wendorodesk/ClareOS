import { CloudflareApiClient } from '../cloudflare-api';
import { encryptSecret, redactSecrets } from '../crypto';
import { decryptSecretWithEnv, getEncryptionKey } from '../security';
import type { WorkerEnv } from '../types';

export interface CloudflareAccountRow {
  id: string;
  organization_id: string;
  account_name: string;
  cf_account_id: string;
  cf_account_type: string | null;
  auth_type: 'api_token' | 'oauth';
  status: string;
  status_message: string | null;
  encrypted_api_token: string | null;
  api_token_iv: string | null;
  encrypted_access_token: string | null;
  access_token_iv: string | null;
  encrypted_refresh_token: string | null;
  refresh_token_iv: string | null;
  key_version: string;
  token_expires_at: string | null;
  oauth_scopes: string | null;
  oauth_subject_email: string | null;
  oauth_connection_id?: string | null;
  authorized_features_json?: string | null;
  granted_scopes_json?: string | null;
  permissions_json: string | null;
  permission_probe_json?: string | null;
  last_verified_at: string | null;
  last_synced_at: string | null;
  sync_status: string | null;
  sync_error: string | null;
  worker_count: number;
  workers_dev_subdomain?: string | null;
  alias?: string | null;
  labels_json?: string | null;
  account_group?: string | null;
  is_default?: number;
  created_by?: string | null;
  created_at: string;
  updated_at: string;
}

/**
 * Resolves a valid Cloudflare Bearer token on the backend only.
 * Never returns credentials to browser clients.
 * Refreshes OAuth access tokens automatically when within 2 minutes of expiry.
 */
export async function resolveAccountToken(
  env: WorkerEnv,
  account: CloudflareAccountRow
): Promise<string> {
  const encKey = getEncryptionKey(env);

  if (account.auth_type === 'api_token') {
    if (!account.encrypted_api_token || !account.api_token_iv) {
      throw new Error('Encrypted API token is missing for this account');
    }
    return decryptSecretWithEnv(account.encrypted_api_token, account.api_token_iv, env);
  }

  // OAuth token path
  if (account.status === 'disconnected') {
    throw new Error('OAuth account has been disconnected. Reauthorization required.');
  }

  if (account.oauth_connection_id) {
    const conn = await env.DB.prepare(
      `SELECT status FROM cloudflare_oauth_connections WHERE id = ? AND organization_id = ?`
    )
      .bind(account.oauth_connection_id, account.organization_id)
      .first<{ status: string }>()
      .catch(() => null);
    if (conn && (conn.status === 'revoked' || conn.status === 'disconnected')) {
      throw new Error(`Cloudflare OAuth connection is ${conn.status}. Reauthorization required.`);
    }
  }

  if (!account.encrypted_access_token || !account.access_token_iv) {
    throw new Error('OAuth access token is missing for this account');
  }

  const expiresSoon =
    account.token_expires_at &&
    new Date(account.token_expires_at).getTime() - Date.now() < 2 * 60 * 1000;

  if (!expiresSoon) {
    return decryptSecretWithEnv(account.encrypted_access_token, account.access_token_iv, env);
  }

  // Attempt refresh if refresh token is available
  if (!account.encrypted_refresh_token || !account.refresh_token_iv) {
    await env.DB.prepare(
      `UPDATE cloudflare_accounts SET status = 'expired', status_message = ?, updated_at = ? WHERE id = ?`
    )
      .bind('OAuth token expired and no refresh token is available. Reauthorization required.', new Date().toISOString(), account.id)
      .run();
    throw new Error('OAuth access token expired. Reauthorization required.');
  }

  const clientId = env.CLOUDFLARE_OAUTH_CLIENT_ID || process.env.CLOUDFLARE_OAUTH_CLIENT_ID;
  const clientSecret = env.CLOUDFLARE_OAUTH_CLIENT_SECRET || process.env.CLOUDFLARE_OAUTH_CLIENT_SECRET || undefined;
  if (!clientId) {
    throw new Error('OAuth client ID is not configured on server to refresh token.');
  }

  const refreshToken = await decryptSecretWithEnv(account.encrypted_refresh_token, account.refresh_token_iv, env);
  const cf = new CloudflareApiClient({ fetchFn: env.fetchImpl });

  try {
    const refreshed = await cf.refreshOAuthToken({ clientId, clientSecret, refreshToken });
    const keyVersion = env.ENCRYPTION_KEY_VERSION || 'v1';
    const encAccess = await encryptSecret(refreshed.access_token, encKey, keyVersion);
    const encRefresh = refreshed.refresh_token
      ? await encryptSecret(refreshed.refresh_token, encKey, keyVersion)
      : null;

    const newExpiresAt = refreshed.expires_in
      ? new Date(Date.now() + refreshed.expires_in * 1000).toISOString()
      : account.token_expires_at;
    const nowIso = new Date().toISOString();

    await env.DB.prepare(
      `UPDATE cloudflare_accounts SET
        encrypted_access_token = ?,
        access_token_iv = ?,
        encrypted_refresh_token = COALESCE(?, encrypted_refresh_token),
        refresh_token_iv = COALESCE(?, refresh_token_iv),
        token_expires_at = ?,
        status = 'connected',
        status_message = 'OAuth token refreshed',
        updated_at = ?
      WHERE id = ?`
    )
      .bind(
        encAccess.ciphertext,
        encAccess.iv,
        encRefresh?.ciphertext ?? null,
        encRefresh?.iv ?? null,
        newExpiresAt,
        nowIso,
        account.id
      )
      .run();

    if (account.oauth_connection_id) {
      await env.DB.prepare(
        `UPDATE cloudflare_oauth_connections SET
          encrypted_access_token = ?,
          access_token_iv = ?,
          encrypted_refresh_token = COALESCE(?, encrypted_refresh_token),
          refresh_token_iv = COALESCE(?, refresh_token_iv),
          token_expires_at = ?,
          status = 'connected',
          status_message = 'OAuth token refreshed',
          last_refreshed_at = ?,
          updated_at = ?
        WHERE id = ? AND organization_id = ?`
      )
        .bind(
          encAccess.ciphertext,
          encAccess.iv,
          encRefresh?.ciphertext ?? null,
          encRefresh?.iv ?? null,
          newExpiresAt,
          nowIso,
          nowIso,
          account.oauth_connection_id,
          account.organization_id
        )
        .run()
        .catch(() => undefined);
    }

    return refreshed.access_token;
  } catch (err) {
    const msg = redactSecrets(err instanceof Error ? err.message : 'OAuth refresh failed');
    const nowIso = new Date().toISOString();
    await env.DB.prepare(
      `UPDATE cloudflare_accounts SET status = 'expired', status_message = ?, updated_at = ? WHERE id = ?`
    )
      .bind(msg, nowIso, account.id)
      .run();
    if (account.oauth_connection_id) {
      await env.DB.prepare(
        `UPDATE cloudflare_oauth_connections SET status = 'expired', status_message = ?, updated_at = ? WHERE id = ? AND organization_id = ?`
      )
        .bind(msg, nowIso, account.oauth_connection_id, account.organization_id)
        .run()
        .catch(() => undefined);
    }
    throw new Error(`OAuth token refresh failed: ${msg}`);
  }
}

/**
 * Strips any encrypted credential columns before returning account records to the browser.
 */
export function sanitizeAccountForClient(row: CloudflareAccountRow) {
  let labels: string[] = [];
  try {
    labels = row.labels_json ? (JSON.parse(row.labels_json) as string[]) : [];
    if (!Array.isArray(labels)) labels = [];
  } catch {
    labels = [];
  }

  let permissions: string[] = [];
  try {
    permissions = row.permissions_json ? (JSON.parse(row.permissions_json) as string[]) : [];
    if (!Array.isArray(permissions)) permissions = [];
  } catch {
    permissions = [];
  }

  let tokenHealth: 'healthy' | 'expiring_soon' | 'expired' | 'error' | 'unknown' = 'unknown';
  if (row.status === 'expired') {
    tokenHealth = 'expired';
  } else if (row.status === 'error' || row.status === 'disconnected') {
    tokenHealth = 'error';
  } else if (row.status === 'connected') {
    if (row.token_expires_at) {
      const msLeft = new Date(row.token_expires_at).getTime() - Date.now();
      if (msLeft <= 0) tokenHealth = 'expired';
      else if (msLeft < 24 * 60 * 60 * 1000) tokenHealth = 'expiring_soon';
      else tokenHealth = 'healthy';
    } else {
      tokenHealth = 'healthy';
    }
  }

  return {
    id: row.id,
    organizationId: row.organization_id,
    accountName: row.account_name,
    alias: row.alias ?? null,
    labels,
    accountGroup: row.account_group ?? null,
    isDefault: Boolean(row.is_default),
    cfAccountId: row.cf_account_id,
    cfAccountType: row.cf_account_type,
    authType: row.auth_type,
    status: row.status,
    statusMessage: row.status_message,
    tokenHealth,
    keyVersion: row.key_version,
    tokenExpiresAt: row.token_expires_at,
    oauthScopes: row.oauth_scopes,
    oauthSubjectEmail: row.oauth_subject_email,
    permissions,
    lastVerifiedAt: row.last_verified_at,
    lastSyncedAt: row.last_synced_at,
    syncStatus: row.sync_status,
    syncError: row.sync_error,
    workerCount: row.worker_count,
    workersDevSubdomain: row.workers_dev_subdomain ?? null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}
