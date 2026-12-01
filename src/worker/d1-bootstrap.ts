import { generateUuid, sha256Hex } from './crypto';
import type { D1DatabaseLike } from './types';

export const REQUIRED_MIGRATIONS = [
  '0001_initial.sql',
  '0002_worker_proxy.sql',
  '0003_proxy_operations_and_metrics.sql',
  '0004_platform_extensions.sql',
  '0005_identity_and_rbac.sql',
  '0006_rate_limits.sql',
  '0007_jwt_rotation.sql',
  '0008_auth_retention_indexes.sql',
  '0009_webauthn_challenge_policy.sql',
  '0010_deployment_reliability.sql',
  '0011_queue_leases_and_attempts.sql',
  '0012_security_and_reliability_hardening.sql',
  '0013_platform_integrations.sql',
  '0014_central_broker_integration.sql',
  '0015_broker_hardening.sql',
  '0016_source_blobs.sql',
  '0017_cloudflare_oauth_integrations.sql',
  '0018_phase1_reliability_and_reconciliation.sql',
  '0019_phase2a_domain_management.sql',
  '0020_phase2b_security_center.sql',
  '0021_phase2c_ai_and_gateway.sql',
  '0022_phase2d_wrangler_and_provisioning.sql',
  '0023_phase2e_sites_apps_onboarding.sql',
  '0024_phase2f_monitoring_incidents_live_tail.sql',
] as const;

const bootstrapPromises = new WeakMap<object, Promise<void>>();

async function ensureColumnExists(
  db: D1DatabaseLike,
  tableName: string,
  columnName: string,
  columnDefinitionSql: string
): Promise<void> {
  const info = await db.prepare(`PRAGMA table_info(${tableName})`).all<{ name: string }>();
  const exists = info.results.some((col) => col.name === columnName);
  if (!exists) {
    await db.prepare(`ALTER TABLE ${tableName} ADD COLUMN ${columnDefinitionSql}`).run();
  }
}

async function runStatements(db: D1DatabaseLike, statements: string[]): Promise<void> {
  for (const sql of statements) {
    const trimmed = sql.trim();
    if (!trimmed) continue;
    await db.prepare(trimmed).run();
  }
}

const MIGRATION_0001_STATEMENTS: string[] = [
  `CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    email TEXT NOT NULL UNIQUE,
    full_name TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    mfa_enabled INTEGER NOT NULL DEFAULT 0,
    mfa_secret_encrypted TEXT,
    mfa_secret_iv TEXT,
    email_verified INTEGER NOT NULL DEFAULT 0,
    last_login_at TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_users_email ON users(email)`,
  `CREATE TABLE IF NOT EXISTS organizations (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    slug TEXT NOT NULL UNIQUE,
    owner_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    sync_interval_minutes INTEGER NOT NULL DEFAULT 15,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_organizations_slug ON organizations(slug)`,
  `CREATE TABLE IF NOT EXISTS organization_members (
    id TEXT PRIMARY KEY,
    organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role TEXT NOT NULL CHECK (role IN ('super_admin', 'org_admin', 'developer', 'viewer')),
    invited_by TEXT REFERENCES users(id) ON DELETE SET NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    UNIQUE(organization_id, user_id)
  )`,
  `CREATE INDEX IF NOT EXISTS idx_org_members_org ON organization_members(organization_id)`,
  `CREATE INDEX IF NOT EXISTS idx_org_members_user ON organization_members(user_id)`,
  `CREATE TABLE IF NOT EXISTS sessions (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    token_hash TEXT NOT NULL UNIQUE,
    csrf_token TEXT NOT NULL,
    ip_address TEXT,
    user_agent TEXT,
    expires_at TEXT NOT NULL,
    revoked_at TEXT,
    created_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_sessions_token_hash ON sessions(token_hash)`,
  `CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id)`,
  `CREATE TABLE IF NOT EXISTS password_resets (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_hash TEXT NOT NULL UNIQUE,
    expires_at TEXT NOT NULL,
    used_at TEXT,
    created_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_password_resets_hash ON password_resets(token_hash)`,
  `CREATE TABLE IF NOT EXISTS cloudflare_accounts (
    id TEXT PRIMARY KEY,
    organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    account_name TEXT NOT NULL,
    cf_account_id TEXT NOT NULL,
    cf_account_type TEXT,
    auth_type TEXT NOT NULL CHECK (auth_type IN ('api_token', 'oauth')),
    status TEXT NOT NULL CHECK (status IN ('connected', 'disconnected', 'error', 'expired', 'pending')) DEFAULT 'pending',
    status_message TEXT,
    encrypted_api_token TEXT,
    api_token_iv TEXT,
    encrypted_access_token TEXT,
    access_token_iv TEXT,
    encrypted_refresh_token TEXT,
    refresh_token_iv TEXT,
    key_version TEXT NOT NULL DEFAULT 'v1',
    token_expires_at TEXT,
    oauth_scopes TEXT,
    oauth_subject_email TEXT,
    permissions_json TEXT,
    last_verified_at TEXT,
    last_synced_at TEXT,
    sync_status TEXT DEFAULT 'idle',
    sync_error TEXT,
    worker_count INTEGER NOT NULL DEFAULT 0,
    created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    UNIQUE(organization_id, cf_account_id)
  )`,
  `CREATE INDEX IF NOT EXISTS idx_cf_accounts_org ON cloudflare_accounts(organization_id)`,
  `CREATE INDEX IF NOT EXISTS idx_cf_accounts_status ON cloudflare_accounts(organization_id, status)`,
  `CREATE TABLE IF NOT EXISTS oauth_states (
    id TEXT PRIMARY KEY,
    organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    state_hash TEXT NOT NULL UNIQUE,
    code_verifier_encrypted TEXT NOT NULL,
    code_verifier_iv TEXT NOT NULL,
    redirect_uri TEXT NOT NULL,
    scopes TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    consumed_at TEXT,
    created_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_oauth_states_hash ON oauth_states(state_hash)`,
  `CREATE TABLE IF NOT EXISTS worker_projects (
    id TEXT PRIMARY KEY,
    organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    slug TEXT NOT NULL,
    description TEXT DEFAULT '',
    main_module TEXT NOT NULL DEFAULT 'src/index.ts',
    compatibility_date TEXT NOT NULL DEFAULT '2026-01-01',
    compatibility_flags_json TEXT NOT NULL DEFAULT '[]',
    observability_enabled INTEGER NOT NULL DEFAULT 1,
    current_revision_id TEXT,
    created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    UNIQUE(organization_id, slug)
  )`,
  `CREATE INDEX IF NOT EXISTS idx_worker_projects_org ON worker_projects(organization_id)`,
  `CREATE TABLE IF NOT EXISTS project_files (
    id TEXT PRIMARY KEY,
    organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    project_id TEXT NOT NULL REFERENCES worker_projects(id) ON DELETE CASCADE,
    file_path TEXT NOT NULL,
    content_type TEXT NOT NULL DEFAULT 'application/javascript+module',
    size_bytes INTEGER NOT NULL DEFAULT 0,
    checksum_sha256 TEXT NOT NULL,
    content_text TEXT,
    r2_key TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    UNIQUE(project_id, file_path)
  )`,
  `CREATE INDEX IF NOT EXISTS idx_project_files_project ON project_files(project_id)`,
  `CREATE TABLE IF NOT EXISTS project_revisions (
    id TEXT PRIMARY KEY,
    organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    project_id TEXT NOT NULL REFERENCES worker_projects(id) ON DELETE CASCADE,
    revision_number INTEGER NOT NULL,
    message TEXT DEFAULT '',
    main_module TEXT NOT NULL,
    compatibility_date TEXT NOT NULL,
    compatibility_flags_json TEXT NOT NULL DEFAULT '[]',
    manifest_json TEXT NOT NULL,
    r2_snapshot_key TEXT NOT NULL,
    checksum_sha256 TEXT NOT NULL,
    created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
    created_at TEXT NOT NULL,
    UNIQUE(project_id, revision_number)
  )`,
  `CREATE INDEX IF NOT EXISTS idx_project_revisions_project ON project_revisions(project_id)`,
  `CREATE TABLE IF NOT EXISTS worker_configurations (
    id TEXT PRIMARY KEY,
    organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    project_id TEXT NOT NULL REFERENCES worker_projects(id) ON DELETE CASCADE,
    environment_name TEXT NOT NULL DEFAULT 'production',
    cloudflare_account_id TEXT REFERENCES cloudflare_accounts(id) ON DELETE CASCADE,
    compatibility_date TEXT,
    compatibility_flags_json TEXT,
    observability_enabled INTEGER,
    routes_json TEXT NOT NULL DEFAULT '[]',
    custom_domains_json TEXT NOT NULL DEFAULT '[]',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_worker_configs_project ON worker_configurations(project_id)`,
  `CREATE TABLE IF NOT EXISTS worker_bindings (
    id TEXT PRIMARY KEY,
    organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    project_id TEXT NOT NULL REFERENCES worker_projects(id) ON DELETE CASCADE,
    environment_name TEXT NOT NULL DEFAULT 'production',
    cloudflare_account_id TEXT REFERENCES cloudflare_accounts(id) ON DELETE CASCADE,
    binding_type TEXT NOT NULL CHECK (binding_type IN ('plain_text', 'secret_text', 'kv_namespace', 'r2_bucket', 'd1', 'durable_object_namespace', 'service', 'queue')),
    binding_name TEXT NOT NULL,
    plain_value TEXT,
    encrypted_value TEXT,
    value_iv TEXT,
    key_version TEXT DEFAULT 'v1',
    resource_id TEXT,
    metadata_json TEXT NOT NULL DEFAULT '{}',
    requires_remote_approval INTEGER NOT NULL DEFAULT 0,
    approved_at TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_worker_bindings_project ON worker_bindings(project_id)`,
  `CREATE TABLE IF NOT EXISTS account_worker_inventory (
    id TEXT PRIMARY KEY,
    organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    cloudflare_account_id TEXT NOT NULL REFERENCES cloudflare_accounts(id) ON DELETE CASCADE,
    script_name TEXT NOT NULL,
    etag TEXT,
    compatibility_date TEXT,
    compatibility_flags_json TEXT NOT NULL DEFAULT '[]',
    usage_model TEXT,
    latest_version_id TEXT,
    latest_deployment_id TEXT,
    bindings_summary_json TEXT NOT NULL DEFAULT '[]',
    handlers_json TEXT NOT NULL DEFAULT '[]',
    modified_on_cf TEXT,
    is_deleted_remote INTEGER NOT NULL DEFAULT 0,
    external_change_detected INTEGER NOT NULL DEFAULT 0,
    managed_project_id TEXT REFERENCES worker_projects(id) ON DELETE SET NULL,
    last_synced_at TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    UNIQUE(cloudflare_account_id, script_name)
  )`,
  `CREATE INDEX IF NOT EXISTS idx_inventory_org ON account_worker_inventory(organization_id)`,
  `CREATE INDEX IF NOT EXISTS idx_inventory_account ON account_worker_inventory(cloudflare_account_id)`,
  `CREATE TABLE IF NOT EXISTS deployment_batches (
    id TEXT PRIMARY KEY,
    organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    project_id TEXT NOT NULL REFERENCES worker_projects(id) ON DELETE CASCADE,
    revision_id TEXT NOT NULL REFERENCES project_revisions(id) ON DELETE RESTRICT,
    environment_name TEXT NOT NULL DEFAULT 'production',
    mode TEXT NOT NULL CHECK (mode IN ('create-new', 'update-existing')),
    status TEXT NOT NULL CHECK (status IN ('Draft', 'Queued', 'Validating', 'Running', 'Success', 'Partial', 'Failed', 'Cancelled')),
    is_rollback INTEGER NOT NULL DEFAULT 0,
    rollback_from_batch_id TEXT,
    total_jobs INTEGER NOT NULL DEFAULT 0,
    succeeded_jobs INTEGER NOT NULL DEFAULT 0,
    failed_jobs INTEGER NOT NULL DEFAULT 0,
    cancelled_jobs INTEGER NOT NULL DEFAULT 0,
    initiated_by TEXT REFERENCES users(id) ON DELETE SET NULL,
    started_at TEXT,
    completed_at TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_deploy_batches_org ON deployment_batches(organization_id)`,
  `CREATE INDEX IF NOT EXISTS idx_deploy_batches_project ON deployment_batches(project_id)`,
  `CREATE TABLE IF NOT EXISTS deployments (
    id TEXT PRIMARY KEY,
    organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    batch_id TEXT NOT NULL REFERENCES deployment_batches(id) ON DELETE CASCADE,
    project_id TEXT NOT NULL REFERENCES worker_projects(id) ON DELETE CASCADE,
    revision_id TEXT NOT NULL REFERENCES project_revisions(id) ON DELETE RESTRICT,
    cloudflare_account_id TEXT NOT NULL REFERENCES cloudflare_accounts(id) ON DELETE CASCADE,
    target_script_name TEXT NOT NULL,
    environment_name TEXT NOT NULL DEFAULT 'production',
    mode TEXT NOT NULL CHECK (mode IN ('create-new', 'update-existing')),
    status TEXT NOT NULL CHECK (status IN ('Draft', 'Queued', 'Validating', 'Running', 'Success', 'Failed', 'Cancelled', 'Retrying')),
    idempotency_key TEXT NOT NULL UNIQUE,
    attempt_count INTEGER NOT NULL DEFAULT 0,
    max_attempts INTEGER NOT NULL DEFAULT 3,
    cf_version_id TEXT,
    cf_deployment_id TEXT,
    error_code TEXT,
    error_message TEXT,
    duration_ms INTEGER,
    logs_json TEXT NOT NULL DEFAULT '[]',
    initiated_by TEXT REFERENCES users(id) ON DELETE SET NULL,
    queued_at TEXT,
    started_at TEXT,
    completed_at TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_deployments_org ON deployments(organization_id)`,
  `CREATE INDEX IF NOT EXISTS idx_deployments_batch ON deployments(batch_id)`,
  `CREATE INDEX IF NOT EXISTS idx_deployments_account ON deployments(cloudflare_account_id)`,
  `CREATE INDEX IF NOT EXISTS idx_deployments_status ON deployments(organization_id, status)`,
  `CREATE TABLE IF NOT EXISTS deployment_attempts (
    id TEXT PRIMARY KEY,
    organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    deployment_id TEXT NOT NULL REFERENCES deployments(id) ON DELETE CASCADE,
    attempt_number INTEGER NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('Running', 'Success', 'Failed', 'Retrying')),
    http_status INTEGER,
    cf_ray_id TEXT,
    error_message TEXT,
    duration_ms INTEGER,
    started_at TEXT NOT NULL,
    completed_at TEXT
  )`,
  `CREATE INDEX IF NOT EXISTS idx_deploy_attempts_deployment ON deployment_attempts(deployment_id)`,
  `CREATE TABLE IF NOT EXISTS deployment_versions (
    id TEXT PRIMARY KEY,
    organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    project_id TEXT NOT NULL REFERENCES worker_projects(id) ON DELETE CASCADE,
    revision_id TEXT NOT NULL REFERENCES project_revisions(id) ON DELETE RESTRICT,
    deployment_id TEXT NOT NULL REFERENCES deployments(id) ON DELETE CASCADE,
    cloudflare_account_id TEXT NOT NULL REFERENCES cloudflare_accounts(id) ON DELETE CASCADE,
    script_name TEXT NOT NULL,
    cf_version_id TEXT,
    cf_deployment_id TEXT,
    r2_snapshot_key TEXT NOT NULL,
    config_snapshot_json TEXT NOT NULL,
    is_active INTEGER NOT NULL DEFAULT 1,
    created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
    created_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_deploy_versions_project ON deployment_versions(project_id)`,
  `CREATE INDEX IF NOT EXISTS idx_deploy_versions_account ON deployment_versions(cloudflare_account_id)`,
  `CREATE TABLE IF NOT EXISTS audit_logs (
    id TEXT PRIMARY KEY,
    organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    actor_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
    action TEXT NOT NULL,
    resource_type TEXT NOT NULL,
    resource_id TEXT,
    status TEXT NOT NULL CHECK (status IN ('success', 'failure', 'denied')),
    ip_address TEXT,
    details_json TEXT NOT NULL DEFAULT '{}',
    created_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_audit_logs_org ON audit_logs(organization_id, created_at DESC)`,
  `CREATE TABLE IF NOT EXISTS notifications (
    id TEXT PRIMARY KEY,
    organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
    level TEXT NOT NULL CHECK (level IN ('info', 'warning', 'error', 'success')),
    title TEXT NOT NULL,
    message TEXT NOT NULL,
    read_at TEXT,
    created_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_notifications_org ON notifications(organization_id, created_at DESC)`,
];

const MIGRATION_0002_TABLES: string[] = [
  `CREATE TABLE IF NOT EXISTS worker_proxy_routes (
    id TEXT PRIMARY KEY,
    organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    primary_cloudflare_account_id TEXT NOT NULL REFERENCES cloudflare_accounts(id) ON DELETE CASCADE,
    zone_id TEXT NOT NULL,
    zone_name TEXT NOT NULL,
    cf_route_id TEXT NOT NULL,
    pattern TEXT NOT NULL,
    script_name TEXT NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('active', 'error', 'removed')) DEFAULT 'active',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    UNIQUE(organization_id, zone_id, pattern)
  )`,
  `CREATE INDEX IF NOT EXISTS idx_proxy_routes_org ON worker_proxy_routes(organization_id)`,
  `CREATE INDEX IF NOT EXISTS idx_proxy_routes_zone ON worker_proxy_routes(zone_id)`,
  `CREATE TABLE IF NOT EXISTS worker_proxy_mappings (
    id TEXT PRIMARY KEY,
    organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    primary_cloudflare_account_id TEXT NOT NULL REFERENCES cloudflare_accounts(id) ON DELETE CASCADE,
    primary_zone_id TEXT NOT NULL,
    primary_zone_name TEXT NOT NULL,
    proxy_worker_script_name TEXT NOT NULL,
    public_hostname TEXT NOT NULL,
    route_pattern TEXT NOT NULL,
    route_id TEXT,
    route_status TEXT NOT NULL CHECK (route_status IN ('active', 'pending', 'error', 'removed')) DEFAULT 'pending',
    secondary_cloudflare_account_id TEXT NOT NULL REFERENCES cloudflare_accounts(id) ON DELETE CASCADE,
    worker_project_id TEXT REFERENCES worker_projects(id) ON DELETE SET NULL,
    secondary_worker_script_name TEXT NOT NULL,
    upstream_worker_url TEXT NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('active', 'disabled', 'pending', 'error')) DEFAULT 'pending',
    health_status TEXT NOT NULL CHECK (health_status IN ('healthy', 'unhealthy', 'unknown')) DEFAULT 'unknown',
    health_check_path TEXT NOT NULL DEFAULT '/',
    last_health_check_at TEXT,
    last_health_latency_ms INTEGER,
    last_health_error TEXT,
    header_policy_json TEXT NOT NULL DEFAULT '{"forwardAuthorization":false,"forwardCookies":false,"addForwardedHost":true}',
    deployment_step_error TEXT,
    created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    UNIQUE(organization_id, public_hostname)
  )`,
  `CREATE INDEX IF NOT EXISTS idx_proxy_mappings_org ON worker_proxy_mappings(organization_id)`,
  `CREATE INDEX IF NOT EXISTS idx_proxy_mappings_status ON worker_proxy_mappings(organization_id, status)`,
  `CREATE INDEX IF NOT EXISTS idx_proxy_mappings_hostname ON worker_proxy_mappings(public_hostname)`,
  `CREATE INDEX IF NOT EXISTS idx_proxy_mappings_secondary ON worker_proxy_mappings(secondary_cloudflare_account_id)`,
  `CREATE TABLE IF NOT EXISTS worker_proxy_logs (
    id TEXT PRIMARY KEY,
    organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    mapping_id TEXT REFERENCES worker_proxy_mappings(id) ON DELETE SET NULL,
    correlation_id TEXT NOT NULL,
    public_hostname TEXT NOT NULL,
    http_method TEXT NOT NULL,
    request_path TEXT NOT NULL,
    upstream_hostname TEXT,
    response_status INTEGER NOT NULL,
    latency_ms INTEGER NOT NULL,
    error_category TEXT,
    error_message TEXT,
    created_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_proxy_logs_org_time ON worker_proxy_logs(organization_id, created_at DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_proxy_logs_hostname ON worker_proxy_logs(public_hostname, created_at DESC)`,
];

const MIGRATION_0003_TABLES: string[] = [
  `CREATE TABLE IF NOT EXISTS worker_proxy_operations (
    id TEXT PRIMARY KEY,
    organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    mapping_id TEXT NOT NULL REFERENCES worker_proxy_mappings(id) ON DELETE CASCADE,
    action TEXT NOT NULL CHECK (action IN ('create', 'update', 'retry', 'enable', 'disable', 'cleanup')),
    operation_status TEXT NOT NULL,
    steps_json TEXT NOT NULL DEFAULT '[]',
    created_resources_json TEXT NOT NULL DEFAULT '{}',
    error_message TEXT,
    initiated_by TEXT REFERENCES users(id) ON DELETE SET NULL,
    started_at TEXT NOT NULL,
    completed_at TEXT,
    created_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_proxy_ops_mapping ON worker_proxy_operations(mapping_id, created_at DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_proxy_ops_org ON worker_proxy_operations(organization_id, created_at DESC)`,
  `CREATE TABLE IF NOT EXISTS worker_proxy_health_checks (
    id TEXT PRIMARY KEY,
    organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    mapping_id TEXT NOT NULL REFERENCES worker_proxy_mappings(id) ON DELETE CASCADE,
    health_status TEXT NOT NULL CHECK (health_status IN ('healthy', 'unhealthy', 'unknown', 'disabled')),
    http_status INTEGER,
    latency_ms INTEGER NOT NULL DEFAULT 0,
    error_message TEXT,
    checked_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_proxy_health_mapping ON worker_proxy_health_checks(mapping_id, checked_at DESC)`,
];

const MIGRATION_0004_TABLES: string[] = [
  `CREATE TABLE IF NOT EXISTS project_git_triggers (
    id TEXT PRIMARY KEY,
    organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    project_id TEXT NOT NULL REFERENCES worker_projects(id) ON DELETE CASCADE,
    provider TEXT NOT NULL DEFAULT 'github',
    repo_full_name TEXT NOT NULL,
    branch_pattern TEXT NOT NULL DEFAULT 'main',
    environment_name TEXT NOT NULL DEFAULT 'production',
    deploy_mode TEXT NOT NULL CHECK (deploy_mode IN ('create-new', 'update-existing')) DEFAULT 'update-existing',
    target_account_ids_json TEXT NOT NULL DEFAULT '[]',
    script_name_override TEXT,
    webhook_token TEXT NOT NULL UNIQUE,
    encrypted_webhook_secret TEXT NOT NULL,
    webhook_secret_iv TEXT NOT NULL,
    key_version TEXT NOT NULL DEFAULT 'v1',
    enabled INTEGER NOT NULL DEFAULT 1,
    last_triggered_at TEXT,
    last_commit_sha TEXT,
    last_batch_id TEXT,
    created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_git_triggers_org ON project_git_triggers(organization_id)`,
  `CREATE INDEX IF NOT EXISTS idx_git_triggers_project ON project_git_triggers(project_id)`,
  `CREATE INDEX IF NOT EXISTS idx_git_triggers_token ON project_git_triggers(webhook_token)`,
  `CREATE TABLE IF NOT EXISTS git_webhook_deliveries (
    id TEXT PRIMARY KEY,
    organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    trigger_id TEXT NOT NULL REFERENCES project_git_triggers(id) ON DELETE CASCADE,
    delivery_id TEXT,
    event_type TEXT NOT NULL,
    branch TEXT,
    commit_sha TEXT,
    commit_message TEXT,
    pusher TEXT,
    status TEXT NOT NULL CHECK (status IN ('triggered', 'ignored', 'rejected', 'failed')),
    batch_id TEXT,
    error_message TEXT,
    created_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_git_deliveries_trigger ON git_webhook_deliveries(trigger_id, created_at DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_git_deliveries_org ON git_webhook_deliveries(organization_id, created_at DESC)`,
  `CREATE TABLE IF NOT EXISTS worker_canary_rollouts (
    id TEXT PRIMARY KEY,
    organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    project_id TEXT REFERENCES worker_projects(id) ON DELETE SET NULL,
    cloudflare_account_id TEXT NOT NULL REFERENCES cloudflare_accounts(id) ON DELETE CASCADE,
    script_name TEXT NOT NULL,
    stable_version_id TEXT NOT NULL,
    canary_version_id TEXT NOT NULL,
    canary_percentage INTEGER NOT NULL DEFAULT 10,
    status TEXT NOT NULL CHECK (status IN ('active', 'promoted', 'rolled_back', 'failed')) DEFAULT 'active',
    auto_rollback_enabled INTEGER NOT NULL DEFAULT 1,
    error_threshold_percent REAL NOT NULL DEFAULT 5.0,
    linked_proxy_mapping_id TEXT REFERENCES worker_proxy_mappings(id) ON DELETE SET NULL,
    cf_deployment_id TEXT,
    last_evaluated_at TEXT,
    rollback_reason TEXT,
    created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_canary_org ON worker_canary_rollouts(organization_id, created_at DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_canary_account ON worker_canary_rollouts(cloudflare_account_id, script_name)`,
  `CREATE TABLE IF NOT EXISTS alert_webhooks (
    id TEXT PRIMARY KEY,
    organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    provider TEXT NOT NULL CHECK (provider IN ('slack', 'discord', 'webhook')),
    target_url TEXT NOT NULL,
    encrypted_signing_secret TEXT,
    signing_secret_iv TEXT,
    key_version TEXT NOT NULL DEFAULT 'v1',
    events_json TEXT NOT NULL DEFAULT '[]',
    enabled INTEGER NOT NULL DEFAULT 1,
    last_triggered_at TEXT,
    last_status_code INTEGER,
    last_error TEXT,
    created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_alert_webhooks_org ON alert_webhooks(organization_id)`,
  `CREATE TABLE IF NOT EXISTS alert_deliveries (
    id TEXT PRIMARY KEY,
    organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    webhook_id TEXT NOT NULL REFERENCES alert_webhooks(id) ON DELETE CASCADE,
    event_type TEXT NOT NULL,
    title TEXT NOT NULL,
    payload_json TEXT NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('sent', 'failed')),
    http_status INTEGER,
    error_message TEXT,
    created_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_alert_deliveries_org ON alert_deliveries(organization_id, created_at DESC)`,
  `CREATE TABLE IF NOT EXISTS worker_tail_sessions (
    id TEXT PRIMARY KEY,
    organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    cloudflare_account_id TEXT NOT NULL REFERENCES cloudflare_accounts(id) ON DELETE CASCADE,
    script_name TEXT NOT NULL,
    cf_tail_id TEXT NOT NULL,
    tail_url TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('active', 'closed', 'expired')) DEFAULT 'active',
    created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
    created_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_tail_sessions_org ON worker_tail_sessions(organization_id, created_at DESC)`,
];

const MIGRATION_0005_TABLES: string[] = [
  `CREATE TABLE IF NOT EXISTS email_verifications (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    email TEXT NOT NULL,
    token_hash TEXT NOT NULL UNIQUE,
    expires_at TEXT NOT NULL,
    verified_at TEXT,
    created_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_email_verifications_hash ON email_verifications(token_hash)`,
  `CREATE TABLE IF NOT EXISTS totp_recovery_codes (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    code_hash TEXT NOT NULL,
    used_at TEXT,
    created_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_totp_recovery_user ON totp_recovery_codes(user_id)`,
  `CREATE TABLE IF NOT EXISTS webauthn_credentials (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    credential_id TEXT NOT NULL UNIQUE,
    public_key_spki TEXT NOT NULL,
    algorithm INTEGER NOT NULL DEFAULT -7,
    transports_json TEXT NOT NULL DEFAULT '[]',
    device_name TEXT NOT NULL DEFAULT 'Passkey',
    sign_count INTEGER NOT NULL DEFAULT 0,
    last_used_at TEXT,
    created_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_webauthn_user ON webauthn_credentials(user_id)`,
  `CREATE TABLE IF NOT EXISTS webauthn_challenges (
    id TEXT PRIMARY KEY,
    user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
    email TEXT,
    challenge TEXT NOT NULL UNIQUE,
    flow_type TEXT NOT NULL CHECK (flow_type IN ('registration', 'authentication')),
    expires_at TEXT NOT NULL,
    consumed_at TEXT,
    created_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_webauthn_challenges_val ON webauthn_challenges(challenge)`,
  `CREATE TABLE IF NOT EXISTS user_oauth_accounts (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    provider TEXT NOT NULL CHECK (provider IN ('google', 'github', 'microsoft')),
    provider_user_id TEXT NOT NULL,
    email TEXT NOT NULL,
    display_name TEXT,
    avatar_url TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    UNIQUE(provider, provider_user_id)
  )`,
  `CREATE INDEX IF NOT EXISTS idx_user_oauth_user ON user_oauth_accounts(user_id)`,
  `CREATE TABLE IF NOT EXISTS user_oauth_states (
    id TEXT PRIMARY KEY,
    provider TEXT NOT NULL CHECK (provider IN ('google', 'github', 'microsoft')),
    mode TEXT NOT NULL CHECK (mode IN ('login', 'link')),
    user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
    state_hash TEXT NOT NULL UNIQUE,
    code_verifier_encrypted TEXT NOT NULL,
    code_verifier_iv TEXT NOT NULL,
    redirect_uri TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    consumed_at TEXT,
    created_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_user_oauth_states_hash ON user_oauth_states(state_hash)`,
  `CREATE TABLE IF NOT EXISTS login_history (
    id TEXT PRIMARY KEY,
    user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
    organization_id TEXT REFERENCES organizations(id) ON DELETE SET NULL,
    email TEXT NOT NULL,
    method TEXT NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('success', 'failure', 'mfa_pending', 'locked')),
    failure_reason TEXT,
    ip_address TEXT,
    user_agent TEXT,
    is_suspicious INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_login_history_user ON login_history(user_id, created_at DESC)`,
  `CREATE TABLE IF NOT EXISTS organization_invitations (
    id TEXT PRIMARY KEY,
    organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    email TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('super_admin', 'org_admin', 'developer', 'operator', 'viewer')),
    custom_permissions_json TEXT NOT NULL DEFAULT '{}',
    token_hash TEXT NOT NULL UNIQUE,
    invited_by TEXT REFERENCES users(id) ON DELETE SET NULL,
    expires_at TEXT NOT NULL,
    accepted_at TEXT,
    created_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_org_invitations_org ON organization_invitations(organization_id, created_at DESC)`,
];

const MIGRATION_0006_TABLES: string[] = [
  `CREATE TABLE IF NOT EXISTS rate_limits (
    rate_key TEXT NOT NULL,
    bucket INTEGER NOT NULL,
    count INTEGER NOT NULL DEFAULT 0,
    expires_at INTEGER NOT NULL,
    PRIMARY KEY (rate_key, bucket)
  )`,
  `CREATE INDEX IF NOT EXISTS idx_rate_limits_expires_at ON rate_limits(expires_at)`,
];

const MIGRATION_0008_STATEMENTS: string[] = [
  `CREATE INDEX IF NOT EXISTS idx_webauthn_challenges_expires ON webauthn_challenges(expires_at, consumed_at)`,
  `CREATE INDEX IF NOT EXISTS idx_email_verifications_expires ON email_verifications(expires_at, verified_at)`,
  `CREATE INDEX IF NOT EXISTS idx_password_resets_expires ON password_resets(expires_at, used_at)`,
  `CREATE INDEX IF NOT EXISTS idx_login_history_created ON login_history(created_at)`,
  `CREATE INDEX IF NOT EXISTS idx_sessions_expires ON sessions(expires_at, revoked_at)`,
  `CREATE INDEX IF NOT EXISTS idx_oauth_states_expires ON oauth_states(expires_at, consumed_at)`,
  `CREATE INDEX IF NOT EXISTS idx_user_oauth_states_expires ON user_oauth_states(expires_at, consumed_at)`,
];

const MIGRATION_0010_TABLES: string[] = [
  `CREATE TABLE IF NOT EXISTS deployment_idempotency (
    id TEXT PRIMARY KEY,
    organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    idempotency_key TEXT NOT NULL,
    request_fingerprint TEXT NOT NULL,
    batch_id TEXT NOT NULL REFERENCES deployment_batches(id) ON DELETE CASCADE,
    response_json TEXT NOT NULL,
    created_at TEXT NOT NULL,
    UNIQUE(organization_id, idempotency_key)
  )`,
  `CREATE INDEX IF NOT EXISTS idx_deploy_idempotency_org_key ON deployment_idempotency(organization_id, idempotency_key)`,
  `CREATE TABLE IF NOT EXISTS deployment_outbox (
    id TEXT PRIMARY KEY,
    organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    batch_id TEXT NOT NULL REFERENCES deployment_batches(id) ON DELETE CASCADE,
    deployment_id TEXT NOT NULL REFERENCES deployments(id) ON DELETE CASCADE,
    payload_json TEXT NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('pending', 'dispatched', 'failed')) DEFAULT 'pending',
    attempts INTEGER NOT NULL DEFAULT 0,
    last_error TEXT,
    created_at TEXT NOT NULL,
    dispatched_at TEXT
  )`,
  `CREATE INDEX IF NOT EXISTS idx_deploy_outbox_status ON deployment_outbox(status, created_at ASC)`,
  `CREATE INDEX IF NOT EXISTS idx_deploy_outbox_batch ON deployment_outbox(batch_id)`,
];

const MIGRATION_0011_TABLES: string[] = [
  `CREATE INDEX IF NOT EXISTS idx_deployments_lease ON deployments(status, lease_expires_at)`,
  `CREATE INDEX IF NOT EXISTS idx_deployments_queue_status ON deployments(organization_id, queue_status)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS idx_deploy_attempts_unique ON deployment_attempts(deployment_id, attempt_number)`,
  `CREATE TABLE IF NOT EXISTS deployment_dlq (
    id TEXT PRIMARY KEY,
    organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    deployment_id TEXT NOT NULL REFERENCES deployments(id) ON DELETE CASCADE,
    batch_id TEXT NOT NULL REFERENCES deployment_batches(id) ON DELETE CASCADE,
    attempt_count INTEGER NOT NULL DEFAULT 0,
    error_code TEXT,
    error_message TEXT,
    payload_json TEXT NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('dead_lettered', 'replayed')) DEFAULT 'dead_lettered',
    replayed_at TEXT,
    replayed_by TEXT REFERENCES users(id) ON DELETE SET NULL,
    created_at TEXT NOT NULL,
    UNIQUE(deployment_id)
  )`,
  `CREATE INDEX IF NOT EXISTS idx_deploy_dlq_org_status ON deployment_dlq(organization_id, status, created_at DESC)`,
];

const MIGRATION_0012_TABLES: string[] = [
  `CREATE UNIQUE INDEX IF NOT EXISTS idx_git_deliveries_trigger_delivery ON git_webhook_deliveries(trigger_id, delivery_id) WHERE delivery_id IS NOT NULL`,
  `CREATE TABLE IF NOT EXISTS ai_usage_daily (
    organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    day_utc TEXT NOT NULL,
    request_count INTEGER NOT NULL DEFAULT 0,
    char_count INTEGER NOT NULL DEFAULT 0,
    updated_at TEXT NOT NULL,
    PRIMARY KEY (organization_id, day_utc)
  )`,
  `CREATE INDEX IF NOT EXISTS idx_proxy_logs_created ON worker_proxy_logs(created_at)`,
  `CREATE INDEX IF NOT EXISTS idx_git_deliveries_created ON git_webhook_deliveries(created_at)`,
  `CREATE INDEX IF NOT EXISTS idx_alert_deliveries_created ON alert_deliveries(created_at)`,
  `CREATE INDEX IF NOT EXISTS idx_tail_sessions_expires ON worker_tail_sessions(expires_at, status)`,
  `CREATE INDEX IF NOT EXISTS idx_deploy_attempts_started ON deployment_attempts(started_at)`,
  `CREATE TABLE IF NOT EXISTS _wm_migration_locks (
    id TEXT PRIMARY KEY,
    holder_id TEXT NOT NULL,
    acquired_at TEXT NOT NULL,
    expires_at TEXT NOT NULL
  )`,
];

const MIGRATION_0013_TABLES: string[] = [
  `CREATE TABLE IF NOT EXISTS auth_tokens (
    id TEXT PRIMARY KEY,
    user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
    email TEXT NOT NULL,
    purpose TEXT NOT NULL CHECK (purpose IN ('magic_link', 'email_otp')),
    token_hash TEXT NOT NULL UNIQUE,
    otp_hash TEXT,
    organization_id TEXT REFERENCES organizations(id) ON DELETE SET NULL,
    attempts INTEGER NOT NULL DEFAULT 0,
    max_attempts INTEGER NOT NULL DEFAULT 5,
    expires_at TEXT NOT NULL,
    consumed_at TEXT,
    ip_address TEXT,
    created_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_auth_tokens_email ON auth_tokens(email, purpose, created_at DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_auth_tokens_expires ON auth_tokens(expires_at, consumed_at)`,
  `CREATE TABLE IF NOT EXISTS cloudflare_oauth_pending (
    id TEXT PRIMARY KEY,
    organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_hash TEXT NOT NULL UNIQUE,
    encrypted_access_token TEXT NOT NULL,
    access_token_iv TEXT NOT NULL,
    encrypted_refresh_token TEXT,
    refresh_token_iv TEXT,
    key_version TEXT NOT NULL DEFAULT 'v1',
    token_expires_at TEXT,
    scopes TEXT NOT NULL,
    oauth_redirect_uri TEXT,
    subject_email TEXT,
    accounts_json TEXT NOT NULL DEFAULT '[]',
    expires_at TEXT NOT NULL,
    consumed_at TEXT,
    created_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_cf_oauth_pending_org ON cloudflare_oauth_pending(organization_id, expires_at)`,
  `CREATE TABLE IF NOT EXISTS cloudflare_resources (
    id TEXT PRIMARY KEY,
    organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    cloudflare_account_id TEXT NOT NULL REFERENCES cloudflare_accounts(id) ON DELETE CASCADE,
    resource_type TEXT NOT NULL,
    resource_id TEXT NOT NULL,
    resource_name TEXT NOT NULL,
    environment_name TEXT NOT NULL DEFAULT 'production',
    managed_by_clareos INTEGER NOT NULL DEFAULT 1,
    metadata_json TEXT NOT NULL DEFAULT '{}',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    UNIQUE(organization_id, cloudflare_account_id, resource_type, resource_id)
  )`,
  `CREATE INDEX IF NOT EXISTS idx_cf_resources_org_acct ON cloudflare_resources(organization_id, cloudflare_account_id, resource_type)`,
  `CREATE TABLE IF NOT EXISTS cloudflare_access_configs (
    organization_id TEXT PRIMARY KEY REFERENCES organizations(id) ON DELETE CASCADE,
    enabled INTEGER NOT NULL DEFAULT 0,
    team_domain TEXT,
    audience_tag TEXT,
    allowed_idp_ids_json TEXT NOT NULL DEFAULT '[]',
    auto_provision_role TEXT NOT NULL DEFAULT 'viewer',
    updated_by TEXT REFERENCES users(id) ON DELETE SET NULL,
    updated_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS turnstile_used_tokens (
    token_hash TEXT PRIMARY KEY,
    action TEXT,
    hostname TEXT,
    expires_at TEXT NOT NULL,
    created_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_turnstile_used_expires ON turnstile_used_tokens(expires_at)`,
  `CREATE TABLE IF NOT EXISTS deployment_provisioning_runs (
    id TEXT PRIMARY KEY,
    organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    project_id TEXT NOT NULL REFERENCES worker_projects(id) ON DELETE CASCADE,
    cloudflare_account_id TEXT NOT NULL REFERENCES cloudflare_accounts(id) ON DELETE CASCADE,
    environment_name TEXT NOT NULL DEFAULT 'production',
    plan_json TEXT NOT NULL DEFAULT '{}',
    results_json TEXT NOT NULL DEFAULT '{}',
    status TEXT NOT NULL CHECK (status IN ('planned', 'running', 'completed', 'failed')) DEFAULT 'planned',
    created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
    created_at TEXT NOT NULL,
    completed_at TEXT
  )`,
  `CREATE INDEX IF NOT EXISTS idx_deploy_prov_runs_org ON deployment_provisioning_runs(organization_id, project_id, created_at DESC)`,
];

const MIGRATION_0014_TABLES: string[] = [
  `CREATE TABLE IF NOT EXISTS broker_installations (
    id TEXT PRIMARY KEY,
    installation_id TEXT NOT NULL UNIQUE,
    origin TEXT NOT NULL,
    callback_url TEXT NOT NULL,
    broker_base_url TEXT NOT NULL,
    domain TEXT NOT NULL,
    label TEXT,
    status TEXT NOT NULL CHECK (status IN ('unregistered', 'pending_verification', 'verified', 'revoked', 'migrated')) DEFAULT 'pending_verification',
    verification_method TEXT CHECK (verification_method IN ('http_well_known', 'dns_txt')),
    installation_secret_encrypted TEXT NOT NULL,
    installation_secret_iv TEXT NOT NULL,
    key_version TEXT NOT NULL DEFAULT 'v1',
    verification_token_encrypted TEXT,
    verification_token_iv TEXT,
    challenge_expires_at TEXT,
    verified_at TEXT,
    last_secret_rotated_at TEXT,
    updated_by TEXT REFERENCES users(id) ON DELETE SET NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_broker_installations_status ON broker_installations(status, updated_at DESC)`,
  `CREATE TABLE IF NOT EXISTS broker_oauth_states (
    id TEXT PRIMARY KEY,
    organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    installation_id TEXT NOT NULL,
    state_hash TEXT NOT NULL UNIQUE,
    nonce_encrypted TEXT NOT NULL,
    nonce_iv TEXT NOT NULL,
    code_verifier_encrypted TEXT NOT NULL,
    code_verifier_iv TEXT NOT NULL,
    key_version TEXT NOT NULL DEFAULT 'v1',
    browser_binding_hash TEXT NOT NULL,
    callback_url TEXT NOT NULL,
    purpose TEXT NOT NULL CHECK (purpose IN ('connect_account', 'reconnect', 'upgrade_scopes')),
    authorization_mode TEXT NOT NULL CHECK (authorization_mode IN ('connect_account', 'reconnect', 'upgrade_scopes')),
    target_account_id TEXT REFERENCES cloudflare_accounts(id) ON DELETE SET NULL,
    requested_scopes_json TEXT NOT NULL DEFAULT '[]',
    requested_capabilities_json TEXT NOT NULL DEFAULT '[]',
    confirm_high_risk INTEGER NOT NULL DEFAULT 0,
    select_accounts INTEGER NOT NULL DEFAULT 0,
    redirect_after TEXT,
    expires_at TEXT NOT NULL,
    consumed_at TEXT,
    created_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_broker_oauth_states_expires ON broker_oauth_states(expires_at, consumed_at)`,
  `CREATE INDEX IF NOT EXISTS idx_broker_oauth_states_org ON broker_oauth_states(organization_id, created_at DESC)`,
  `CREATE TABLE IF NOT EXISTS broker_oauth_pending (
    id TEXT PRIMARY KEY,
    organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    installation_id TEXT NOT NULL,
    token_hash TEXT NOT NULL UNIQUE,
    purpose TEXT NOT NULL CHECK (purpose IN ('connect_account', 'reconnect', 'upgrade_scopes')),
    authorization_mode TEXT NOT NULL CHECK (authorization_mode IN ('connect_account', 'reconnect', 'upgrade_scopes')),
    target_account_id TEXT REFERENCES cloudflare_accounts(id) ON DELETE SET NULL,
    cloudflare_sub TEXT NOT NULL,
    email TEXT,
    name TEXT,
    two_factor_enabled INTEGER NOT NULL DEFAULT 0,
    requested_scopes_json TEXT NOT NULL DEFAULT '[]',
    requested_capabilities_json TEXT NOT NULL DEFAULT '[]',
    granted_scopes_json TEXT NOT NULL DEFAULT '[]',
    missing_scopes_json TEXT NOT NULL DEFAULT '[]',
    scope_grant_status TEXT NOT NULL CHECK (scope_grant_status IN ('full', 'partial', 'unknown_omitted')) DEFAULT 'partial',
    encrypted_access_token TEXT NOT NULL,
    access_token_iv TEXT NOT NULL,
    encrypted_refresh_token TEXT,
    refresh_token_iv TEXT,
    key_version TEXT NOT NULL DEFAULT 'v1',
    token_expires_at TEXT,
    accounts_json TEXT NOT NULL DEFAULT '[]',
    expires_at TEXT NOT NULL,
    consumed_at TEXT,
    created_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_broker_oauth_pending_org ON broker_oauth_pending(organization_id, expires_at)`,
];

const MIGRATION_0015_TABLES: string[] = [
  `CREATE INDEX IF NOT EXISTS idx_broker_installations_origin ON broker_installations(origin, status, updated_at DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_broker_oauth_states_inst ON broker_oauth_states(installation_id, consumed_at, expires_at)`,
  `CREATE INDEX IF NOT EXISTS idx_broker_oauth_pending_inst ON broker_oauth_pending(installation_id, consumed_at, expires_at)`,
  `CREATE INDEX IF NOT EXISTS idx_cf_accounts_broker_inst ON cloudflare_accounts(organization_id, broker_installation_id)`,
];

const MIGRATION_0016_TABLES: string[] = [
  `CREATE TABLE IF NOT EXISTS _wm_source_blobs (
    key TEXT PRIMARY KEY,
    body TEXT NOT NULL,
    encoding TEXT NOT NULL DEFAULT 'utf8',
    content_type TEXT,
    size_bytes INTEGER NOT NULL DEFAULT 0,
    updated_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_wm_source_blobs_updated ON _wm_source_blobs(updated_at)`,
];

const MIGRATION_0017_TABLES: string[] = [
  `CREATE TABLE IF NOT EXISTS cloudflare_oauth_connections (
    id TEXT PRIMARY KEY,
    organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    provider TEXT NOT NULL DEFAULT 'cloudflare',
    auth_method TEXT NOT NULL DEFAULT 'pkce_public',
    status TEXT NOT NULL CHECK (status IN ('connected', 'expired', 'revoked', 'disconnected', 'error')) DEFAULT 'connected',
    status_message TEXT,
    subject_id TEXT,
    subject_email TEXT,
    subject_name TEXT,
    requested_scopes_json TEXT NOT NULL DEFAULT '[]',
    granted_scopes_json TEXT NOT NULL DEFAULT '[]',
    requested_features_json TEXT NOT NULL DEFAULT '[]',
    authorized_account_ids_json TEXT NOT NULL DEFAULT '[]',
    authorized_accounts_json TEXT NOT NULL DEFAULT '[]',
    encrypted_access_token TEXT,
    access_token_iv TEXT,
    encrypted_refresh_token TEXT,
    refresh_token_iv TEXT,
    key_version TEXT NOT NULL DEFAULT 'v1',
    token_expires_at TEXT,
    redirect_uri TEXT,
    connected_at TEXT NOT NULL,
    last_synced_at TEXT,
    last_refreshed_at TEXT,
    revoked_at TEXT,
    disconnected_at TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_cf_oauth_conn_user_org ON cloudflare_oauth_connections(user_id, organization_id, status)`,
  `CREATE INDEX IF NOT EXISTS idx_cf_oauth_conn_org ON cloudflare_oauth_connections(organization_id, created_at DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_cf_accounts_oauth_conn ON cloudflare_accounts(oauth_connection_id)`,
];

const MIGRATION_0018_TABLES: string[] = [
  `UPDATE cloudflare_access_configs SET id = COALESCE(id, organization_id), created_at = COALESCE(created_at, updated_at) WHERE id IS NULL OR created_at IS NULL`,
  `CREATE INDEX IF NOT EXISTS idx_canary_rollouts_status_eval ON worker_canary_rollouts(status, last_evaluated_at, evaluation_lock_until)`,
  `CREATE INDEX IF NOT EXISTS idx_proxy_mappings_status_health ON worker_proxy_mappings(status, last_health_check_at, health_check_lock_until)`,
];

const MIGRATION_0019_TABLES: string[] = [
  `CREATE TABLE IF NOT EXISTS domain_profiles (
    id TEXT PRIMARY KEY,
    organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    cloudflare_account_id TEXT NOT NULL REFERENCES cloudflare_accounts(id) ON DELETE CASCADE,
    cf_zone_id TEXT NOT NULL,
    domain_name TEXT NOT NULL,
    zone_status TEXT NOT NULL DEFAULT 'pending',
    zone_type TEXT DEFAULT 'full',
    paused INTEGER NOT NULL DEFAULT 0,
    nameservers_json TEXT NOT NULL DEFAULT '[]',
    original_nameservers_json TEXT NOT NULL DEFAULT '[]',
    ssl_status TEXT DEFAULT 'unavailable',
    ssl_mode TEXT,
    ssl_available INTEGER NOT NULL DEFAULT 0,
    last_checked_at TEXT,
    last_diagnostics_json TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    UNIQUE(organization_id, cf_zone_id)
  )`,
  `CREATE INDEX IF NOT EXISTS idx_domain_profiles_org ON domain_profiles(organization_id, domain_name)`,
  `CREATE INDEX IF NOT EXISTS idx_domain_profiles_acct ON domain_profiles(cloudflare_account_id, cf_zone_id)`,
  `CREATE TABLE IF NOT EXISTS domain_mappings (
    id TEXT PRIMARY KEY,
    organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    cloudflare_account_id TEXT NOT NULL REFERENCES cloudflare_accounts(id) ON DELETE CASCADE,
    cf_zone_id TEXT NOT NULL,
    zone_name TEXT NOT NULL,
    hostname TEXT NOT NULL,
    route_pattern TEXT NOT NULL DEFAULT '',
    destination_type TEXT NOT NULL CHECK (destination_type IN ('clareos_app', 'external_origin', 'dns_only')),
    project_id TEXT REFERENCES worker_projects(id) ON DELETE SET NULL,
    target_account_id TEXT REFERENCES cloudflare_accounts(id) ON DELETE SET NULL,
    target_script_name TEXT,
    proxy_mapping_id TEXT REFERENCES worker_proxy_mappings(id) ON DELETE SET NULL,
    cf_custom_domain_id TEXT,
    cf_route_id TEXT,
    dns_record_id TEXT,
    dns_record_type TEXT,
    dns_record_content TEXT,
    proxied INTEGER NOT NULL DEFAULT 0,
    expected_dns_json TEXT NOT NULL DEFAULT '[]',
    status TEXT NOT NULL CHECK (status IN ('active', 'pending', 'warning', 'error', 'disabled')) DEFAULT 'pending',
    last_verified_at TEXT,
    last_diagnostics_json TEXT,
    created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    UNIQUE(organization_id, hostname, route_pattern)
  )`,
  `CREATE INDEX IF NOT EXISTS idx_domain_mappings_org ON domain_mappings(organization_id, hostname)`,
  `CREATE INDEX IF NOT EXISTS idx_domain_mappings_zone ON domain_mappings(organization_id, cf_zone_id)`,
  `CREATE INDEX IF NOT EXISTS idx_domain_mappings_project ON domain_mappings(organization_id, project_id)`,
];

const MIGRATION_0020_TABLES: string[] = [
  `CREATE TABLE IF NOT EXISTS cloudflare_turnstile_configs (
    organization_id TEXT PRIMARY KEY REFERENCES organizations(id) ON DELETE CASCADE,
    enabled INTEGER NOT NULL DEFAULT 0,
    site_key TEXT NOT NULL DEFAULT '',
    encrypted_secret_key TEXT,
    secret_key_iv TEXT,
    key_version TEXT NOT NULL DEFAULT 'v1',
    allowed_hostnames_json TEXT NOT NULL DEFAULT '[]',
    enforce_on_login INTEGER NOT NULL DEFAULT 0,
    enforce_on_register INTEGER NOT NULL DEFAULT 0,
    last_verified_at TEXT,
    last_verify_status TEXT,
    last_verify_message TEXT,
    updated_by TEXT REFERENCES users(id) ON DELETE SET NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_turnstile_configs_enabled ON cloudflare_turnstile_configs(enabled)`,
  `CREATE TABLE IF NOT EXISTS cloudflare_access_app_states (
    id TEXT PRIMARY KEY,
    organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    cloudflare_account_id TEXT NOT NULL REFERENCES cloudflare_accounts(id) ON DELETE CASCADE,
    cf_app_id TEXT NOT NULL,
    app_name TEXT NOT NULL DEFAULT '',
    app_domain TEXT NOT NULL DEFAULT '',
    verification_status TEXT NOT NULL CHECK (
      verification_status IN ('protected', 'partially_configured', 'not_configured', 'configuration_error', 'unavailable')
    ) DEFAULT 'not_configured',
    policy_count INTEGER NOT NULL DEFAULT 0,
    issues_json TEXT NOT NULL DEFAULT '[]',
    last_verified_at TEXT,
    verified_by TEXT REFERENCES users(id) ON DELETE SET NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    UNIQUE(organization_id, cloudflare_account_id, cf_app_id)
  )`,
  `CREATE INDEX IF NOT EXISTS idx_access_app_states_org ON cloudflare_access_app_states(organization_id, cloudflare_account_id)`,
];

const MIGRATION_0021_TABLES: string[] = [
  `CREATE TABLE IF NOT EXISTS ai_provider_credentials (
    id TEXT PRIMARY KEY,
    organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    cloudflare_account_id TEXT NOT NULL REFERENCES cloudflare_accounts(id) ON DELETE CASCADE,
    gateway_id TEXT,
    provider TEXT NOT NULL,
    label TEXT NOT NULL,
    auth_method TEXT NOT NULL DEFAULT 'api_key',
    base_url TEXT,
    encrypted_secret TEXT NOT NULL,
    secret_iv TEXT NOT NULL,
    key_version TEXT NOT NULL DEFAULT 'v1',
    last_verified_at TEXT,
    last_verify_status TEXT NOT NULL CHECK (
      last_verify_status IN ('verified', 'failed', 'unverified', 'unsupported')
    ) DEFAULT 'unverified',
    last_verify_message TEXT,
    created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
    updated_by TEXT REFERENCES users(id) ON DELETE SET NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    UNIQUE(organization_id, cloudflare_account_id, provider, label)
  )`,
  `CREATE INDEX IF NOT EXISTS idx_ai_provider_creds_org_acct
    ON ai_provider_credentials(organization_id, cloudflare_account_id, provider)`,
  `CREATE TABLE IF NOT EXISTS ai_gateway_profiles (
    id TEXT PRIMARY KEY,
    organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    cloudflare_account_id TEXT NOT NULL REFERENCES cloudflare_accounts(id) ON DELETE CASCADE,
    gateway_id TEXT NOT NULL,
    desired_config_json TEXT NOT NULL DEFAULT '{}',
    applied_config_json TEXT,
    sync_status TEXT NOT NULL CHECK (
      sync_status IN ('saved_only', 'applied', 'drift', 'error')
    ) DEFAULT 'saved_only',
    last_applied_at TEXT,
    last_verified_at TEXT,
    last_error TEXT,
    updated_by TEXT REFERENCES users(id) ON DELETE SET NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    UNIQUE(organization_id, cloudflare_account_id, gateway_id)
  )`,
  `CREATE INDEX IF NOT EXISTS idx_ai_gateway_profiles_org_acct
    ON ai_gateway_profiles(organization_id, cloudflare_account_id, gateway_id)`,
  `CREATE TABLE IF NOT EXISTS ai_proposed_changes (
    id TEXT PRIMARY KEY,
    organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    cloudflare_account_id TEXT REFERENCES cloudflare_accounts(id) ON DELETE SET NULL,
    actor_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
    domain TEXT NOT NULL CHECK (
      domain IN ('dns', 'proxy', 'security', 'worker', 'deployment', 'ai_gateway')
    ),
    title TEXT NOT NULL,
    summary TEXT NOT NULL,
    action_type TEXT NOT NULL,
    target_json TEXT NOT NULL DEFAULT '{}',
    proposal_json TEXT NOT NULL DEFAULT '{}',
    validation_status TEXT NOT NULL CHECK (
      validation_status IN ('valid', 'invalid')
    ),
    validation_errors_json TEXT NOT NULL DEFAULT '[]',
    status TEXT NOT NULL CHECK (
      status IN ('proposed', 'executed', 'rejected', 'failed')
    ) DEFAULT 'proposed',
    executed_result_json TEXT,
    created_at TEXT NOT NULL,
    confirmed_at TEXT,
    executed_at TEXT
  )`,
  `CREATE INDEX IF NOT EXISTS idx_ai_proposed_changes_org_time
    ON ai_proposed_changes(organization_id, created_at DESC)`,
];

const MIGRATION_0022_TABLES: string[] = [
  `CREATE UNIQUE INDEX IF NOT EXISTS idx_deploy_prov_runs_idem
    ON deployment_provisioning_runs(organization_id, idempotency_key)
    WHERE idempotency_key IS NOT NULL`,
  `CREATE TABLE IF NOT EXISTS project_build_runners (
    id TEXT PRIMARY KEY,
    organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    project_id TEXT NOT NULL REFERENCES worker_projects(id) ON DELETE CASCADE,
    runner_type TEXT NOT NULL CHECK (runner_type IN ('external_webhook', 'github_actions')),
    webhook_url TEXT,
    github_repo TEXT,
    github_workflow_id TEXT,
    github_ref TEXT,
    encrypted_auth_token TEXT,
    auth_token_iv TEXT,
    key_version TEXT NOT NULL DEFAULT 'v1',
    created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
    updated_at TEXT NOT NULL,
    created_at TEXT NOT NULL,
    UNIQUE(organization_id, project_id)
  )`,
  `CREATE INDEX IF NOT EXISTS idx_build_runners_org_proj
    ON project_build_runners(organization_id, project_id)`,
  `CREATE TABLE IF NOT EXISTS project_build_runs (
    id TEXT PRIMARY KEY,
    organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    project_id TEXT NOT NULL REFERENCES worker_projects(id) ON DELETE CASCADE,
    environment_name TEXT NOT NULL DEFAULT 'production',
    runner_type TEXT NOT NULL CHECK (runner_type IN ('external_webhook', 'github_actions', 'none')),
    status TEXT NOT NULL CHECK (
      status IN ('planned', 'approved', 'queued', 'running', 'succeeded', 'failed', 'cancelled', 'runner_unavailable')
    ) DEFAULT 'planned',
    package_manager TEXT,
    build_command TEXT,
    output_directory TEXT,
    detected_scripts_json TEXT NOT NULL DEFAULT '{}',
    plan_json TEXT NOT NULL DEFAULT '{}',
    logs_json TEXT NOT NULL DEFAULT '[]',
    external_run_id TEXT,
    external_run_url TEXT,
    error_message TEXT,
    idempotency_key TEXT,
    approved_by TEXT REFERENCES users(id) ON DELETE SET NULL,
    approved_at TEXT,
    started_at TEXT,
    completed_at TEXT,
    timeout_at TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_build_runs_org_proj
    ON project_build_runs(organization_id, project_id, created_at DESC)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS idx_build_runs_idem
    ON project_build_runs(organization_id, idempotency_key)
    WHERE idempotency_key IS NOT NULL`,
];

const MIGRATION_0023_TABLES: string[] = [
  `CREATE TABLE IF NOT EXISTS application_onboarding_states (
    id TEXT PRIMARY KEY,
    organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    project_id TEXT REFERENCES worker_projects(id) ON DELETE CASCADE,
    app_name TEXT,
    status TEXT NOT NULL CHECK (status IN ('in_progress', 'completed', 'paused')) DEFAULT 'in_progress',
    current_step INTEGER NOT NULL DEFAULT 1,
    skipped_steps_json TEXT NOT NULL DEFAULT '[]',
    step_data_json TEXT NOT NULL DEFAULT '{}',
    last_error TEXT,
    created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
    updated_by TEXT REFERENCES users(id) ON DELETE SET NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    completed_at TEXT
  )`,
  `CREATE INDEX IF NOT EXISTS idx_app_onboarding_org
    ON application_onboarding_states(organization_id, updated_at DESC)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS idx_app_onboarding_proj
    ON application_onboarding_states(organization_id, project_id)
    WHERE project_id IS NOT NULL`,
  `CREATE TABLE IF NOT EXISTS application_health_checks (
    id TEXT PRIMARY KEY,
    organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    project_id TEXT NOT NULL REFERENCES worker_projects(id) ON DELETE CASCADE,
    target_url TEXT NOT NULL,
    source_type TEXT NOT NULL CHECK (source_type IN ('custom_domain', 'workers_dev', 'proxy', 'route', 'manual')),
    check_status TEXT NOT NULL CHECK (check_status IN ('succeeded', 'failed', 'unavailable')),
    http_status INTEGER,
    response_time_ms INTEGER,
    ssl_status TEXT,
    dns_status TEXT,
    route_status TEXT,
    error_message TEXT,
    diagnostics_json TEXT NOT NULL DEFAULT '{}',
    checked_by TEXT REFERENCES users(id) ON DELETE SET NULL,
    checked_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_app_health_checks_org_proj
    ON application_health_checks(organization_id, project_id, checked_at DESC)`,
];

const MIGRATION_0024_TABLES: string[] = [
  `CREATE TABLE IF NOT EXISTS application_monitoring_configs (
    id TEXT PRIMARY KEY,
    organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    project_id TEXT NOT NULL REFERENCES worker_projects(id) ON DELETE CASCADE,
    enabled INTEGER NOT NULL DEFAULT 0,
    interval_seconds INTEGER NOT NULL DEFAULT 300 CHECK (interval_seconds >= 60 AND interval_seconds <= 86400),
    target_url TEXT,
    source_type TEXT NOT NULL DEFAULT 'custom_domain' CHECK (source_type IN ('custom_domain', 'workers_dev', 'proxy', 'route', 'manual')),
    expected_status_min INTEGER NOT NULL DEFAULT 200 CHECK (expected_status_min >= 100 AND expected_status_min <= 599),
    expected_status_max INTEGER NOT NULL DEFAULT 399 CHECK (expected_status_max >= 100 AND expected_status_max <= 599),
    expected_body_substring TEXT,
    latency_degraded_ms INTEGER NOT NULL DEFAULT 2500 CHECK (latency_degraded_ms >= 100 AND latency_degraded_ms <= 30000),
    failure_threshold INTEGER NOT NULL DEFAULT 2 CHECK (failure_threshold >= 1 AND failure_threshold <= 10),
    recovery_threshold INTEGER NOT NULL DEFAULT 1 CHECK (recovery_threshold >= 1 AND recovery_threshold <= 5),
    notify_on_failure INTEGER NOT NULL DEFAULT 1,
    notify_on_recovery INTEGER NOT NULL DEFAULT 1,
    notify_email TEXT,
    current_state TEXT NOT NULL DEFAULT 'not_yet_checked' CHECK (current_state IN ('not_configured', 'not_yet_checked', 'healthy', 'degraded', 'failed', 'unavailable')),
    consecutive_failures INTEGER NOT NULL DEFAULT 0,
    consecutive_successes INTEGER NOT NULL DEFAULT 0,
    last_check_at TEXT,
    last_success_at TEXT,
    last_failure_at TEXT,
    last_recovered_at TEXT,
    last_http_status INTEGER,
    last_latency_ms INTEGER,
    last_tls_status TEXT,
    last_tls_expires_at TEXT,
    last_dns_status TEXT,
    last_error TEXT,
    lock_id TEXT,
    lock_until TEXT,
    updated_by TEXT REFERENCES users(id) ON DELETE SET NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    UNIQUE(organization_id, project_id)
  )`,
  `CREATE INDEX IF NOT EXISTS idx_app_monitoring_org_enabled
    ON application_monitoring_configs(organization_id, enabled, last_check_at)`,
  `CREATE INDEX IF NOT EXISTS idx_app_monitoring_due
    ON application_monitoring_configs(enabled, lock_until, last_check_at)`,
  `CREATE TABLE IF NOT EXISTS monitoring_incidents (
    id TEXT PRIMARY KEY,
    organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    project_id TEXT REFERENCES worker_projects(id) ON DELETE CASCADE,
    fingerprint TEXT NOT NULL,
    title TEXT NOT NULL,
    summary TEXT NOT NULL,
    severity TEXT NOT NULL CHECK (severity IN ('critical', 'warning', 'info')) DEFAULT 'warning',
    status TEXT NOT NULL CHECK (status IN ('open', 'acknowledged', 'investigating', 'resolved')) DEFAULT 'open',
    trigger_source TEXT NOT NULL CHECK (trigger_source IN ('health_monitor', 'deployment', 'proxy', 'canary', 'manual')) DEFAULT 'health_monitor',
    target_url TEXT,
    related_deployment_id TEXT,
    related_account_id TEXT,
    failure_count INTEGER NOT NULL DEFAULT 1,
    consecutive_failures INTEGER NOT NULL DEFAULT 1,
    first_seen_at TEXT NOT NULL,
    last_seen_at TEXT NOT NULL,
    acknowledged_at TEXT,
    acknowledged_by TEXT REFERENCES users(id) ON DELETE SET NULL,
    resolved_at TEXT,
    resolved_by TEXT REFERENCES users(id) ON DELETE SET NULL,
    resolution_note TEXT,
    notification_status_json TEXT NOT NULL DEFAULT '{}',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_monitoring_incidents_org_status
    ON monitoring_incidents(organization_id, status, last_seen_at DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_monitoring_incidents_fp
    ON monitoring_incidents(organization_id, fingerprint, status)`,
  `CREATE INDEX IF NOT EXISTS idx_monitoring_incidents_proj
    ON monitoring_incidents(organization_id, project_id, last_seen_at DESC)`,
  `CREATE TABLE IF NOT EXISTS monitoring_incident_events (
    id TEXT PRIMARY KEY,
    organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    incident_id TEXT NOT NULL REFERENCES monitoring_incidents(id) ON DELETE CASCADE,
    event_type TEXT NOT NULL CHECK (event_type IN ('opened', 'failure_recorded', 'degraded_recorded', 'recovered', 'status_changed', 'notification_sent', 'notification_failed', 'note_added', 'ai_explanation_generated')),
    message TEXT NOT NULL,
    metadata_json TEXT NOT NULL DEFAULT '{}',
    actor_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
    created_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_incident_events_inc
    ON monitoring_incident_events(incident_id, created_at DESC)`,
];

async function ensureMigrationTrackingMetadata(db: D1DatabaseLike): Promise<void> {
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS _wm_migrations (
        name TEXT PRIMARY KEY,
        applied_at TEXT NOT NULL
      )`
    )
    .run();
  await ensureColumnExists(db, '_wm_migrations', 'checksum', 'checksum TEXT');
  await ensureColumnExists(db, '_wm_migrations', 'status', "status TEXT NOT NULL DEFAULT 'applied'");
  await ensureColumnExists(db, '_wm_migrations', 'error_message', 'error_message TEXT');
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS _wm_migration_locks (
        id TEXT PRIMARY KEY,
        holder_id TEXT NOT NULL,
        acquired_at TEXT NOT NULL,
        expires_at TEXT NOT NULL
      )`
    )
    .run();
}

async function acquireMigrationLock(db: D1DatabaseLike, holderId: string): Promise<boolean> {
  const lockId = 'schema_migration_lock';
  const now = new Date();
  const nowIso = now.toISOString();
  const expiresIso = new Date(now.getTime() + 60_000).toISOString();

  await db
    .prepare(`DELETE FROM _wm_migration_locks WHERE id = ? AND expires_at <= ?`)
    .bind(lockId, nowIso)
    .run();

  const res = await db
    .prepare(
      `INSERT OR IGNORE INTO _wm_migration_locks (id, holder_id, acquired_at, expires_at)
       VALUES (?, ?, ?, ?)`
    )
    .bind(lockId, holderId, nowIso, expiresIso)
    .run();

  return Number(res.meta?.changes ?? 0) > 0;
}

async function releaseMigrationLock(db: D1DatabaseLike, holderId: string): Promise<void> {
  await db
    .prepare(`DELETE FROM _wm_migration_locks WHERE id = 'schema_migration_lock' AND holder_id = ?`)
    .bind(holderId)
    .run()
    .catch(() => undefined);
}

async function recordMigrationOutcome(
  db: D1DatabaseLike,
  name: string,
  appliedAt: string,
  checksumInput: unknown,
  status: 'applied' | 'failed',
  errorMessage: string | null
): Promise<void> {
  const checksum = sha256Hex(JSON.stringify(checksumInput));
  await db
    .prepare(
      `INSERT INTO _wm_migrations (name, applied_at, checksum, status, error_message)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(name) DO UPDATE SET
         applied_at = excluded.applied_at,
         checksum = excluded.checksum,
         status = excluded.status,
         error_message = excluded.error_message`
    )
    .bind(name, appliedAt, checksum, status, errorMessage)
    .run();
}

export async function getSchemaMigrationStatus(db: D1DatabaseLike): Promise<{
  required: readonly string[];
  applied: string[];
  missing: string[];
}> {
  const [wmTable, d1Table] = await Promise.all([
    db
      .prepare(`SELECT name FROM sqlite_master WHERE type = 'table' AND name = '_wm_migrations'`)
      .first<{ name: string }>(),
    db
      .prepare(`SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'd1_migrations'`)
      .first<{ name: string }>(),
  ]);

  if (!wmTable && !d1Table) {
    return {
      required: REQUIRED_MIGRATIONS,
      applied: [],
      missing: [...REQUIRED_MIGRATIONS],
    };
  }

  const appliedSet = new Set<string>();
  const failedSet = new Set<string>();

  if (wmTable) {
    const info = await db.prepare(`PRAGMA table_info(_wm_migrations)`).all<{ name: string }>();
    const hasStatus = info.results.some((c) => c.name === 'status');
    const rows = hasStatus
      ? await db.prepare(`SELECT name, status FROM _wm_migrations`).all<{ name: string; status?: string }>()
      : await db.prepare(`SELECT name FROM _wm_migrations`).all<{ name: string; status?: string }>();

    for (const r of rows.results) {
      if (hasStatus && r.status && r.status !== 'applied') {
        failedSet.add(r.name);
      } else {
        appliedSet.add(r.name);
      }
    }
  }

  if (d1Table) {
    const d1Rows = await db.prepare(`SELECT name FROM d1_migrations`).all<{ name: string }>();
    for (const r of d1Rows.results) {
      if (!failedSet.has(r.name)) {
        appliedSet.add(r.name);
      }
    }
  }

  for (const failed of failedSet) {
    appliedSet.delete(failed);
  }

  const missing = REQUIRED_MIGRATIONS.filter((m) => !appliedSet.has(m));
  return {
    required: REQUIRED_MIGRATIONS,
    applied: REQUIRED_MIGRATIONS.filter((m) => appliedSet.has(m)),
    missing,
  };
}

async function performBootstrap(
  db: D1DatabaseLike,
  options?: { disableRuntimeMutations?: boolean }
): Promise<void> {
  if (options?.disableRuntimeMutations) {
    const status = await getSchemaMigrationStatus(db);
    if (status.missing.length > 0) {
      throw new Error(
        `Runtime migrations are disabled (DISABLE_RUNTIME_MIGRATIONS=true), and database is missing required migrations: ${status.missing.join(', ')}. Run wrangler d1 migrations apply first.`
      );
    }
    return;
  }

  await ensureMigrationTrackingMetadata(db);

  const preCheck = await getSchemaMigrationStatus(db);
  if (preCheck.missing.length === 0) {
    return;
  }

  const holderId = generateUuid();
  let acquired = false;
  for (let attempt = 0; attempt < 5; attempt++) {
    acquired = await acquireMigrationLock(db, holderId);
    if (acquired) break;
    await new Promise((resolve) => setTimeout(resolve, 150));
    const recheck = await getSchemaMigrationStatus(db);
    if (recheck.missing.length === 0) {
      return;
    }
  }

  if (!acquired) {
    throw new Error('Could not acquire D1 migration lock; another isolate is applying schema updates.');
  }

  try {
    const existing = await db.prepare(`SELECT name FROM _wm_migrations WHERE status = 'applied'`).all<{ name: string }>();
    const applied = new Set(existing.results.map((r) => r.name));

    if (REQUIRED_MIGRATIONS.every((m) => applied.has(m))) {
      return;
    }

    const now = new Date().toISOString();

    const executeMigrationStep = async (
      name: string,
      checksumSeed: unknown,
      fn: () => Promise<void>
    ): Promise<void> => {
      if (applied.has(name)) return;
      try {
        await fn();
        await recordMigrationOutcome(db, name, now, checksumSeed, 'applied', null);
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        await recordMigrationOutcome(db, name, now, checksumSeed, 'failed', msg).catch(() => undefined);
        throw err;
      }
    };

    await executeMigrationStep('0001_initial.sql', MIGRATION_0001_STATEMENTS, async () => {
      await runStatements(db, MIGRATION_0001_STATEMENTS);
    });

    await executeMigrationStep('0002_worker_proxy.sql', MIGRATION_0002_TABLES, async () => {
      await ensureColumnExists(db, 'cloudflare_accounts', 'workers_dev_subdomain', 'workers_dev_subdomain TEXT');
      await ensureColumnExists(db, 'account_worker_inventory', 'workers_dev_url', 'workers_dev_url TEXT');
      await ensureColumnExists(
        db,
        'account_worker_inventory',
        'workers_dev_enabled',
        'workers_dev_enabled INTEGER NOT NULL DEFAULT 0'
      );
      await ensureColumnExists(
        db,
        'account_worker_inventory',
        'proxy_status',
        "proxy_status TEXT NOT NULL DEFAULT 'unconfigured'"
      );
      await ensureColumnExists(db, 'deployments', 'workers_dev_url', 'workers_dev_url TEXT');
      await runStatements(db, MIGRATION_0002_TABLES);
    });

    await executeMigrationStep('0003_proxy_operations_and_metrics.sql', MIGRATION_0003_TABLES, async () => {
      await ensureColumnExists(
        db,
        'worker_proxy_mappings',
        'operation_status',
        "operation_status TEXT NOT NULL DEFAULT 'Active'"
      );
      await runStatements(db, MIGRATION_0003_TABLES);
    });

    await executeMigrationStep('0004_platform_extensions.sql', MIGRATION_0004_TABLES, async () => {
      await ensureColumnExists(
        db,
        'worker_proxy_mappings',
        'gateway_policy_json',
        "gateway_policy_json TEXT NOT NULL DEFAULT '{}'"
      );
      await ensureColumnExists(db, 'worker_proxy_mappings', 'jwt_secret_encrypted', 'jwt_secret_encrypted TEXT');
      await ensureColumnExists(db, 'worker_proxy_mappings', 'jwt_secret_iv', 'jwt_secret_iv TEXT');
      await runStatements(db, MIGRATION_0004_TABLES);
    });

    await executeMigrationStep('0005_identity_and_rbac.sql', MIGRATION_0005_TABLES, async () => {
      const memberInfo = await db.prepare(`PRAGMA table_info(organization_members)`).all<{ name: string }>();
      const hasCustomPerms = memberInfo.results.some((col) => col.name === 'custom_permissions_json');
      if (!hasCustomPerms) {
        await runStatements(db, [
          `CREATE TABLE IF NOT EXISTS organization_members_new (
            id TEXT PRIMARY KEY,
            organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
            user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            role TEXT NOT NULL CHECK (role IN ('super_admin', 'org_admin', 'developer', 'operator', 'viewer')),
            custom_permissions_json TEXT NOT NULL DEFAULT '{}',
            invited_by TEXT REFERENCES users(id) ON DELETE SET NULL,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL,
            UNIQUE(organization_id, user_id)
          )`,
          `INSERT OR IGNORE INTO organization_members_new (id, organization_id, user_id, role, custom_permissions_json, invited_by, created_at, updated_at)
           SELECT id, organization_id, user_id, role, '{}', invited_by, created_at, updated_at FROM organization_members`,
          `DROP TABLE organization_members`,
          `ALTER TABLE organization_members_new RENAME TO organization_members`,
          `CREATE INDEX IF NOT EXISTS idx_org_members_org ON organization_members(organization_id)`,
          `CREATE INDEX IF NOT EXISTS idx_org_members_user ON organization_members(user_id)`,
        ]);
      }
      await ensureColumnExists(db, 'users', 'failed_login_attempts', 'failed_login_attempts INTEGER NOT NULL DEFAULT 0');
      await ensureColumnExists(db, 'users', 'locked_until', 'locked_until TEXT');
      await ensureColumnExists(db, 'users', 'email_verified_at', 'email_verified_at TEXT');
      await ensureColumnExists(db, 'users', 'password_updated_at', 'password_updated_at TEXT');
      await ensureColumnExists(db, 'sessions', 'last_active_at', 'last_active_at TEXT');
      await ensureColumnExists(db, 'sessions', 'idle_expires_at', 'idle_expires_at TEXT');
      await ensureColumnExists(db, 'sessions', 'mfa_verified', 'mfa_verified INTEGER NOT NULL DEFAULT 1');
      await ensureColumnExists(db, 'sessions', 'device_label', 'device_label TEXT');
      await ensureColumnExists(db, 'sessions', 'auth_method', "auth_method TEXT NOT NULL DEFAULT 'password'");
      await ensureColumnExists(db, 'cloudflare_accounts', 'alias', 'alias TEXT');
      await ensureColumnExists(db, 'cloudflare_accounts', 'labels_json', "labels_json TEXT NOT NULL DEFAULT '[]'");
      await ensureColumnExists(db, 'cloudflare_accounts', 'account_group', 'account_group TEXT');
      await ensureColumnExists(db, 'cloudflare_accounts', 'is_default', 'is_default INTEGER NOT NULL DEFAULT 0');
      await runStatements(db, MIGRATION_0005_TABLES);
    });

    await executeMigrationStep('0006_rate_limits.sql', MIGRATION_0006_TABLES, async () => {
      await runStatements(db, MIGRATION_0006_TABLES);
    });

    await executeMigrationStep('0007_jwt_rotation.sql', ['jwt_prev_secret_encrypted', 'jwt_prev_secret_iv'], async () => {
      await ensureColumnExists(db, 'worker_proxy_mappings', 'jwt_prev_secret_encrypted', 'jwt_prev_secret_encrypted TEXT');
      await ensureColumnExists(db, 'worker_proxy_mappings', 'jwt_prev_secret_iv', 'jwt_prev_secret_iv TEXT');
    });

    await executeMigrationStep('0008_auth_retention_indexes.sql', MIGRATION_0008_STATEMENTS, async () => {
      await runStatements(db, MIGRATION_0008_STATEMENTS);
    });

    await executeMigrationStep('0009_webauthn_challenge_policy.sql', ['webauthn_challenges.user_verification'], async () => {
      await ensureColumnExists(
        db,
        'webauthn_challenges',
        'user_verification',
        "user_verification TEXT NOT NULL DEFAULT 'preferred'"
      );
    });

    await executeMigrationStep('0010_deployment_reliability.sql', MIGRATION_0010_TABLES, async () => {
      await runStatements(db, MIGRATION_0010_TABLES);
    });

    await executeMigrationStep('0011_queue_leases_and_attempts.sql', MIGRATION_0011_TABLES, async () => {
      await ensureColumnExists(db, 'deployments', 'lease_owner', 'lease_owner TEXT');
      await ensureColumnExists(db, 'deployments', 'lease_expires_at', 'lease_expires_at TEXT');
      await ensureColumnExists(db, 'deployments', 'queue_status', "queue_status TEXT NOT NULL DEFAULT 'queued'");
      await ensureColumnExists(db, 'deployments', 'last_error_at', 'last_error_at TEXT');
      await ensureColumnExists(db, 'deployments', 'next_retry_at', 'next_retry_at TEXT');
      await runStatements(db, MIGRATION_0011_TABLES);
    });

    await executeMigrationStep('0012_security_and_reliability_hardening.sql', MIGRATION_0012_TABLES, async () => {
      await ensureColumnExists(db, 'git_webhook_deliveries', 'outcome_json', 'outcome_json TEXT');
      await ensureColumnExists(db, 'git_webhook_deliveries', 'http_status', 'http_status INTEGER');
      await ensureColumnExists(db, 'users', 'totp_last_counter', 'totp_last_counter INTEGER');
      await ensureColumnExists(db, 'organizations', 'ai_enabled', 'ai_enabled INTEGER NOT NULL DEFAULT 1');
      await ensureColumnExists(db, 'deployments', 'cf_etag', 'cf_etag TEXT');
      await ensureColumnExists(db, 'deployment_versions', 'cf_etag', 'cf_etag TEXT');
      await ensureColumnExists(db, 'deployment_versions', 'effective_manifest_json', 'effective_manifest_json TEXT');
      await ensureColumnExists(db, 'cloudflare_accounts', 'last_attempted_sync_at', 'last_attempted_sync_at TEXT');
      await ensureColumnExists(db, 'cloudflare_accounts', 'last_successful_sync_at', 'last_successful_sync_at TEXT');
      await ensureColumnExists(db, 'cloudflare_accounts', 'sync_partial_error', 'sync_partial_error TEXT');
      await runStatements(db, MIGRATION_0012_TABLES);
    });

    await executeMigrationStep('0013_platform_integrations.sql', MIGRATION_0013_TABLES, async () => {
      await ensureColumnExists(db, 'cloudflare_accounts', 'oauth_redirect_uri', 'oauth_redirect_uri TEXT');
      await ensureColumnExists(db, 'cloudflare_accounts', 'granted_scopes_json', 'granted_scopes_json TEXT');
      await ensureColumnExists(db, 'cloudflare_accounts', 'permission_probe_json', 'permission_probe_json TEXT');
      await ensureColumnExists(db, 'cloudflare_accounts', 'last_permission_check_at', 'last_permission_check_at TEXT');
      await ensureColumnExists(db, 'cloudflare_accounts', 'selected_accounts_json', 'selected_accounts_json TEXT');
      await runStatements(db, MIGRATION_0013_TABLES);
    });

    await executeMigrationStep('0014_central_broker_integration.sql', MIGRATION_0014_TABLES, async () => {
      await runStatements(db, MIGRATION_0014_TABLES);
      await ensureColumnExists(db, 'cloudflare_accounts', 'connection_origin', "connection_origin TEXT NOT NULL DEFAULT 'direct'");
      await ensureColumnExists(db, 'cloudflare_accounts', 'broker_installation_id', 'broker_installation_id TEXT');
      await ensureColumnExists(db, 'cloudflare_accounts', 'cloudflare_sub', 'cloudflare_sub TEXT');
      await ensureColumnExists(db, 'cloudflare_accounts', 'requested_scopes_json', 'requested_scopes_json TEXT');
      await ensureColumnExists(db, 'cloudflare_accounts', 'missing_scopes_json', 'missing_scopes_json TEXT');
      await ensureColumnExists(db, 'cloudflare_accounts', 'requested_capabilities_json', 'requested_capabilities_json TEXT');
      await ensureColumnExists(db, 'cloudflare_accounts', 'granted_capabilities_json', 'granted_capabilities_json TEXT');
      await ensureColumnExists(db, 'cloudflare_accounts', 'scope_grant_status', 'scope_grant_status TEXT');
      await ensureColumnExists(db, 'cloudflare_accounts', 'upstream_revocation_status', 'upstream_revocation_status TEXT');
      await ensureColumnExists(db, 'cloudflare_accounts', 'upstream_revoked_at', 'upstream_revoked_at TEXT');
      await ensureColumnExists(db, 'cloudflare_accounts', 'upstream_revocation_error', 'upstream_revocation_error TEXT');
      await db.prepare(`UPDATE cloudflare_accounts SET connection_origin = 'api_token' WHERE auth_type = 'api_token'`).run();
    });

    await executeMigrationStep('0015_broker_hardening.sql', MIGRATION_0015_TABLES, async () => {
      await ensureColumnExists(
        db,
        'broker_installations',
        'organization_id',
        'organization_id TEXT REFERENCES organizations(id) ON DELETE SET NULL'
      );
      await ensureColumnExists(
        db,
        'broker_installations',
        'previous_installation_secret_encrypted',
        'previous_installation_secret_encrypted TEXT'
      );
      await ensureColumnExists(
        db,
        'broker_installations',
        'previous_installation_secret_iv',
        'previous_installation_secret_iv TEXT'
      );
      await ensureColumnExists(
        db,
        'broker_installations',
        'pending_installation_secret_encrypted',
        'pending_installation_secret_encrypted TEXT'
      );
      await ensureColumnExists(
        db,
        'broker_installations',
        'pending_installation_secret_iv',
        'pending_installation_secret_iv TEXT'
      );
      await ensureColumnExists(db, 'broker_installations', 'rotation_state', "rotation_state TEXT NOT NULL DEFAULT 'idle'");
      await ensureColumnExists(db, 'broker_installations', 'rotation_started_at', 'rotation_started_at TEXT');
      await ensureColumnExists(db, 'broker_installations', 'rotation_lock_id', 'rotation_lock_id TEXT');
      await ensureColumnExists(db, 'broker_installations', 'rotation_lock_until', 'rotation_lock_until TEXT');
      await ensureColumnExists(db, 'broker_installations', 'revoked_at', 'revoked_at TEXT');
      await ensureColumnExists(
        db,
        'broker_installations',
        'deactivated_by',
        'deactivated_by TEXT REFERENCES users(id) ON DELETE SET NULL'
      );
      await ensureColumnExists(db, 'broker_installations', 'deactivation_reason', 'deactivation_reason TEXT');
      await ensureColumnExists(db, 'cloudflare_accounts', 'refresh_lock_id', 'refresh_lock_id TEXT');
      await ensureColumnExists(db, 'cloudflare_accounts', 'refresh_lock_until', 'refresh_lock_until TEXT');
      await runStatements(db, MIGRATION_0015_TABLES);
    });

    await executeMigrationStep('0016_source_blobs.sql', MIGRATION_0016_TABLES, async () => {
      await runStatements(db, MIGRATION_0016_TABLES);
    });

    await executeMigrationStep('0017_cloudflare_oauth_integrations.sql', MIGRATION_0017_TABLES, async () => {
      await ensureColumnExists(db, 'oauth_states', 'flow_source', "flow_source TEXT NOT NULL DEFAULT 'accounts'");
      await ensureColumnExists(db, 'oauth_states', 'requested_features_json', "requested_features_json TEXT NOT NULL DEFAULT '[]'");
      await ensureColumnExists(db, 'oauth_states', 'select_accounts', 'select_accounts INTEGER NOT NULL DEFAULT 0');
      await ensureColumnExists(db, 'oauth_states', 'response_mode', "response_mode TEXT NOT NULL DEFAULT 'popup'");
      await ensureColumnExists(db, 'oauth_states', 'target_connection_id', 'target_connection_id TEXT');
      await ensureColumnExists(db, 'cloudflare_accounts', 'oauth_connection_id', 'oauth_connection_id TEXT');
      await ensureColumnExists(db, 'cloudflare_accounts', 'authorized_features_json', "authorized_features_json TEXT NOT NULL DEFAULT '[]'");
      await runStatements(db, MIGRATION_0017_TABLES);
    });

    await executeMigrationStep('0018_phase1_reliability_and_reconciliation.sql', MIGRATION_0018_TABLES, async () => {
      await ensureColumnExists(db, 'cloudflare_access_configs', 'id', 'id TEXT');
      await ensureColumnExists(
        db,
        'cloudflare_access_configs',
        'enforce_admin_routes',
        'enforce_admin_routes INTEGER NOT NULL DEFAULT 0'
      );
      await ensureColumnExists(
        db,
        'cloudflare_access_configs',
        'auto_provision_users',
        'auto_provision_users INTEGER NOT NULL DEFAULT 0'
      );
      await ensureColumnExists(
        db,
        'cloudflare_access_configs',
        'created_by',
        'created_by TEXT REFERENCES users(id) ON DELETE SET NULL'
      );
      await ensureColumnExists(db, 'cloudflare_access_configs', 'created_at', 'created_at TEXT');

      await ensureColumnExists(db, 'project_git_triggers', 'encrypted_github_token', 'encrypted_github_token TEXT');
      await ensureColumnExists(db, 'project_git_triggers', 'github_token_iv', 'github_token_iv TEXT');
      await ensureColumnExists(db, 'project_git_triggers', 'last_sync_status', 'last_sync_status TEXT');
      await ensureColumnExists(db, 'project_git_triggers', 'last_sync_error', 'last_sync_error TEXT');
      await ensureColumnExists(db, 'project_git_triggers', 'last_synced_at', 'last_synced_at TEXT');
      await ensureColumnExists(db, 'project_files', 'managed_source', "managed_source TEXT NOT NULL DEFAULT 'manual'");
      await ensureColumnExists(db, 'git_webhook_deliveries', 'synced_files_count', 'synced_files_count INTEGER');
      await ensureColumnExists(db, 'git_webhook_deliveries', 'revision_id', 'revision_id TEXT');

      await ensureColumnExists(db, 'worker_canary_rollouts', 'evaluation_lock_id', 'evaluation_lock_id TEXT');
      await ensureColumnExists(db, 'worker_canary_rollouts', 'evaluation_lock_until', 'evaluation_lock_until TEXT');
      await ensureColumnExists(db, 'worker_canary_rollouts', 'last_metric_source', 'last_metric_source TEXT');
      await ensureColumnExists(db, 'worker_canary_rollouts', 'last_error_rate_percent', 'last_error_rate_percent REAL');
      await ensureColumnExists(db, 'worker_canary_rollouts', 'last_sample_count', 'last_sample_count INTEGER NOT NULL DEFAULT 0');
      await ensureColumnExists(db, 'worker_canary_rollouts', 'health_state', "health_state TEXT NOT NULL DEFAULT 'healthy'");
      await ensureColumnExists(db, 'worker_canary_rollouts', 'degradation_alert_sent_at', 'degradation_alert_sent_at TEXT');

      await ensureColumnExists(db, 'worker_proxy_mappings', 'last_health_failure_category', 'last_health_failure_category TEXT');
      await ensureColumnExists(db, 'worker_proxy_mappings', 'last_health_diagnostics_json', 'last_health_diagnostics_json TEXT');
      await ensureColumnExists(db, 'worker_proxy_mappings', 'health_check_lock_id', 'health_check_lock_id TEXT');
      await ensureColumnExists(db, 'worker_proxy_mappings', 'health_check_lock_until', 'health_check_lock_until TEXT');
      await ensureColumnExists(db, 'worker_proxy_mappings', 'unhealthy_alert_sent_at', 'unhealthy_alert_sent_at TEXT');
      await ensureColumnExists(db, 'worker_proxy_mappings', 'last_health_transition_at', 'last_health_transition_at TEXT');
      await ensureColumnExists(db, 'worker_proxy_health_checks', 'failure_category', 'failure_category TEXT');
      await ensureColumnExists(db, 'worker_proxy_health_checks', 'diagnostics_json', 'diagnostics_json TEXT');

      await runStatements(db, MIGRATION_0018_TABLES);
    });

    await executeMigrationStep('0019_phase2a_domain_management.sql', MIGRATION_0019_TABLES, async () => {
      await runStatements(db, MIGRATION_0019_TABLES);
    });

    await executeMigrationStep('0020_phase2b_security_center.sql', MIGRATION_0020_TABLES, async () => {
      await runStatements(db, MIGRATION_0020_TABLES);
    });

    await executeMigrationStep('0021_phase2c_ai_and_gateway.sql', MIGRATION_0021_TABLES, async () => {
      await runStatements(db, MIGRATION_0021_TABLES);
    });

    await executeMigrationStep('0022_phase2d_wrangler_and_provisioning.sql', MIGRATION_0022_TABLES, async () => {
      await ensureColumnExists(db, 'worker_configurations', 'config_format', "config_format TEXT NOT NULL DEFAULT 'toml'");
      await ensureColumnExists(db, 'worker_configurations', 'raw_config_text', 'raw_config_text TEXT');
      await ensureColumnExists(db, 'worker_configurations', 'preserved_unknown_json', "preserved_unknown_json TEXT NOT NULL DEFAULT '{}'");
      await ensureColumnExists(db, 'worker_configurations', 'durable_objects_json', "durable_objects_json TEXT NOT NULL DEFAULT '[]'");
      await ensureColumnExists(db, 'worker_configurations', 'do_migrations_json', "do_migrations_json TEXT NOT NULL DEFAULT '[]'");
      await ensureColumnExists(db, 'worker_configurations', 'queues_consumers_json', "queues_consumers_json TEXT NOT NULL DEFAULT '[]'");
      await ensureColumnExists(db, 'worker_configurations', 'build_config_json', "build_config_json TEXT NOT NULL DEFAULT '{}'");
      await ensureColumnExists(db, 'worker_configurations', 'assets_config_json', "assets_config_json TEXT NOT NULL DEFAULT '{}'");
      await ensureColumnExists(db, 'worker_configurations', 'validation_json', "validation_json TEXT NOT NULL DEFAULT '{}'");
      await ensureColumnExists(db, 'worker_configurations', 'last_saved_snapshot_json', 'last_saved_snapshot_json TEXT');
      await ensureColumnExists(db, 'worker_configurations', 'last_deployed_snapshot_json', 'last_deployed_snapshot_json TEXT');
      await ensureColumnExists(db, 'worker_configurations', 'last_deployed_at', 'last_deployed_at TEXT');
      await ensureColumnExists(db, 'worker_configurations', 'sync_status', "sync_status TEXT NOT NULL DEFAULT 'saved_only'");
      await ensureColumnExists(db, 'deployment_provisioning_runs', 'idempotency_key', 'idempotency_key TEXT');
      await ensureColumnExists(db, 'deployment_provisioning_runs', 'verification_json', "verification_json TEXT NOT NULL DEFAULT '{}'");
      await ensureColumnExists(db, 'deployment_provisioning_runs', 'selection_overrides_json', "selection_overrides_json TEXT NOT NULL DEFAULT '{}'");
      await runStatements(db, MIGRATION_0022_TABLES);
    });

    await executeMigrationStep('0023_phase2e_sites_apps_onboarding.sql', MIGRATION_0023_TABLES, async () => {
      await runStatements(db, MIGRATION_0023_TABLES);
    });

    await executeMigrationStep('0024_phase2f_monitoring_incidents_live_tail.sql', MIGRATION_0024_TABLES, async () => {
      await ensureColumnExists(db, 'application_health_checks', 'is_scheduled', 'is_scheduled INTEGER NOT NULL DEFAULT 0');
      await ensureColumnExists(db, 'application_health_checks', 'degraded_reason', 'degraded_reason TEXT');
      await ensureColumnExists(db, 'application_health_checks', 'tls_expires_at', 'tls_expires_at TEXT');
      await ensureColumnExists(db, 'application_health_checks', 'tls_issuer', 'tls_issuer TEXT');
      await ensureColumnExists(db, 'application_health_checks', 'response_bytes_read', 'response_bytes_read INTEGER');

      await ensureColumnExists(
        db,
        'worker_tail_sessions',
        'project_id',
        'project_id TEXT REFERENCES worker_projects(id) ON DELETE SET NULL'
      );
      await ensureColumnExists(
        db,
        'worker_tail_sessions',
        'stream_mode',
        "stream_mode TEXT NOT NULL DEFAULT 'sse_proxy'"
      );
      await ensureColumnExists(
        db,
        'worker_tail_sessions',
        'max_duration_seconds',
        'max_duration_seconds INTEGER NOT NULL DEFAULT 900'
      );
      await ensureColumnExists(
        db,
        'worker_tail_sessions',
        'filters_json',
        "filters_json TEXT NOT NULL DEFAULT '{}'"
      );
      await ensureColumnExists(db, 'worker_tail_sessions', 'last_activity_at', 'last_activity_at TEXT');
      await ensureColumnExists(db, 'worker_tail_sessions', 'closed_at', 'closed_at TEXT');
      await ensureColumnExists(
        db,
        'worker_tail_sessions',
        'events_streamed',
        'events_streamed INTEGER NOT NULL DEFAULT 0'
      );
      await ensureColumnExists(db, 'worker_tail_sessions', 'last_error', 'last_error TEXT');

      await runStatements(db, MIGRATION_0024_TABLES);
    });
  } finally {
    await releaseMigrationLock(db, holderId);
  }
}

/**
 * Ensures an auto-provisioned Cloudflare D1 database has all FlareOS tables and
 * migrations applied on first isolate boot, unless DISABLE_RUNTIME_MIGRATIONS=true
 * (in which case it fails closed if any required migration is missing).
 */
export async function ensureD1SchemaBootstrapped(
  db: D1DatabaseLike,
  options?: { disableRuntimeMutations?: boolean }
): Promise<void> {
  if (!options?.disableRuntimeMutations) {
    const cached = bootstrapPromises.get(db as object);
    if (cached) {
      return cached;
    }
  }
  const promise = performBootstrap(db, options).catch((err) => {
    bootstrapPromises.delete(db as object);
    throw err;
  });
  if (!options?.disableRuntimeMutations) {
    bootstrapPromises.set(db as object, promise);
  }
  return promise;
}
