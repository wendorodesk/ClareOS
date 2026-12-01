export type Role = 'super_admin' | 'org_admin' | 'developer' | 'operator' | 'viewer';

export type PermissionKey =
  | 'accounts.read'
  | 'accounts.write'
  | 'accounts.delete'
  | 'workers.read'
  | 'workers.write'
  | 'workers.deploy'
  | 'workers.delete'
  | 'projects.read'
  | 'projects.write'
  | 'projects.secrets'
  | 'proxy.read'
  | 'proxy.write'
  | 'resources.read'
  | 'resources.write'
  | 'resources.destructive'
  | 'monitoring.read'
  | 'monitoring.write'
  | 'team.read'
  | 'team.write'
  | 'org.settings'
  | 'audit.read'
  | 'security.manage'
  | 'ai.use'
  | 'automation.manage';

export type DeploymentStatus =
  | 'Draft'
  | 'Queued'
  | 'Validating'
  | 'Running'
  | 'Success'
  | 'Failed'
  | 'Cancelled'
  | 'Retrying';

export interface OrganizationMembership {
  organizationId: string;
  organizationName: string;
  organizationSlug: string;
  role: Role;
  syncIntervalMinutes?: number;
  aiEnabled?: boolean;
  memberCount?: number;
  accountCount?: number;
  createdAt?: string;
}

export interface AuthUser {
  id: string;
  email: string;
  fullName: string;
  role: Role;
  customPermissions?: Record<string, boolean>;
  permissions?: PermissionKey[];
  mfaEnabled?: boolean;
  mfaVerified?: boolean;
  emailVerified?: boolean;
  organizationId: string;
  organizationName: string;
  organizationSlug: string;
  syncIntervalMinutes?: number;
  aiEnabled?: boolean;
}

export interface SessionRecord {
  id: string;
  organization_id: string;
  organization_name: string;
  ip_address: string | null;
  user_agent: string | null;
  device_label: string | null;
  auth_method: string;
  mfa_verified: number;
  last_active_at: string | null;
  idle_expires_at: string | null;
  expires_at: string;
  created_at: string;
  isCurrent: boolean;
}

export interface LoginHistoryRecord {
  id: string;
  email: string;
  method: string;
  status: 'success' | 'failure' | 'mfa_pending' | 'locked';
  failure_reason: string | null;
  ip_address: string | null;
  user_agent: string | null;
  is_suspicious: number;
  created_at: string;
}

export interface PasskeyRecord {
  id: string;
  credential_id: string;
  device_name: string;
  algorithm: number;
  last_used_at: string | null;
  created_at: string;
}

export interface OrganizationInvitation {
  id: string;
  email: string;
  role: Role;
  expires_at: string;
  accepted_at: string | null;
  created_at: string;
}

export interface CloudflareAccount {
  id: string;
  organizationId: string;
  accountName: string;
  alias?: string | null;
  labels?: string[];
  accountGroup?: string | null;
  isDefault?: boolean;
  cfAccountId: string;
  cfAccountType: string | null;
  authType: 'api_token' | 'oauth';
  status: 'connected' | 'disconnected' | 'error' | 'expired' | 'pending';
  statusMessage: string | null;
  tokenHealth?: 'healthy' | 'expiring_soon' | 'expired' | 'error' | 'unknown';
  keyVersion: string;
  tokenExpiresAt: string | null;
  oauthScopes: string | null;
  oauthSubjectEmail: string | null;
  permissions: string[];
  lastVerifiedAt: string | null;
  lastSyncedAt: string | null;
  syncStatus: string | null;
  syncError: string | null;
  workerCount: number;
  workersDevSubdomain?: string | null;
  createdAt: string;
  updatedAt: string;
}

export type CloudflareOAuthFeatureId =
  | 'account_identity'
  | 'zones_read'
  | 'dns_edit'
  | 'workers_read'
  | 'workers_write'
  | 'analytics_read';

export interface CloudflareOAuthFeature {
  id: CloudflareOAuthFeatureId;
  label: string;
  description: string;
  required: boolean;
  defaultSelected: boolean;
  scopes: string[];
  highRisk: boolean;
}

export interface CloudflareOAuthMissingFeature {
  id: CloudflareOAuthFeatureId;
  label: string;
  description: string;
  missingScopes: string[];
  requiredScopes: string[];
}

export interface CloudflareOAuthConnection {
  id: string;
  organizationId: string;
  userId: string;
  provider: string;
  authMethod: 'pkce_public' | 'pkce_confidential' | string;
  status: 'connected' | 'expired' | 'revoked' | 'disconnected' | 'error';
  statusMessage: string | null;
  tokenHealth: 'healthy' | 'expiring_soon' | 'expired' | 'revoked' | 'disconnected' | 'error';
  subjectId: string | null;
  subjectEmail: string | null;
  subjectName: string | null;
  requestedScopes: string[];
  grantedScopes: string[];
  requestedFeatures: string[];
  grantedFeatures: CloudflareOAuthFeatureId[];
  missingFeatures: CloudflareOAuthMissingFeature[];
  authorizedAccountIds: string[];
  authorizedAccounts: Array<{ id: string; name: string; type: string | null }>;
  tokenExpiresAt: string | null;
  hasRefreshToken: boolean;
  redirectUri: string | null;
  connectedAt: string;
  lastSyncedAt: string | null;
  lastRefreshedAt: string | null;
  revokedAt: string | null;
  disconnectedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CloudflareIntegrationStatus {
  configured: boolean;
  clientIdConfigured: boolean;
  authMethod: 'pkce_public' | 'pkce_confidential' | string;
  tokenEndpointAuthMethod: 'none' | 'client_secret_post' | string;
  redirectUri: string;
  callbackPath: string;
  description: string;
  endpoints: {
    authorization: string;
    token: string;
    revoke: string;
    userinfo: string;
    openidConfiguration: string;
  };
  featureCatalog: CloudflareOAuthFeature[];
  defaultFeatures: CloudflareOAuthFeatureId[];
  defaultScopes: string[];
  connections: CloudflareOAuthConnection[];
  activeConnection: CloudflareOAuthConnection | null;
}

export interface WorkerInventoryItem {
  id: string;
  organization_id: string;
  cloudflare_account_id: string;
  account_name: string;
  cf_account_id: string;
  account_status: string;
  script_name: string;
  etag: string | null;
  compatibility_date: string | null;
  compatibility_flags: string[];
  usage_model: string | null;
  latest_version_id: string | null;
  latest_deployment_id: string | null;
  bindings_summary: Array<{ name: string; type: string }>;
  handlers: string[];
  modified_on_cf: string | null;
  is_deleted_remote: number;
  external_change_detected: number;
  managed_project_id: string | null;
  managed_project_name: string | null;
  workers_dev_url?: string | null;
  workers_dev_enabled?: number;
  proxy_status?: string;
  last_synced_at: string;
}

export interface WorkerProject {
  id: string;
  organization_id: string;
  name: string;
  slug: string;
  description: string;
  main_module: string;
  compatibility_date: string;
  compatibilityFlags: string[];
  observabilityEnabled: boolean;
  current_revision_id: string | null;
  file_count?: number;
  revision_count?: number;
  active_target_count?: number;
  created_at: string;
  updated_at: string;
}

export interface ProjectFile {
  id: string;
  file_path: string;
  content_type: string;
  size_bytes: number;
  checksum_sha256: string;
  content_text: string | null;
  r2_key: string | null;
  updated_at: string;
}

export interface ProjectBinding {
  id: string;
  environment_name: string;
  cloudflare_account_id: string | null;
  binding_type:
    | 'plain_text'
    | 'secret_text'
    | 'kv_namespace'
    | 'r2_bucket'
    | 'd1'
    | 'durable_object_namespace'
    | 'service'
    | 'queue';
  binding_name: string;
  plain_value: string | null;
  isSecretConfigured: boolean;
  resource_id: string | null;
  metadata: Record<string, unknown>;
  requires_remote_approval: number;
  approved_at: string | null;
  updated_at: string;
}

export interface DeploymentLogEntry {
  timestamp: string;
  level: 'info' | 'warn' | 'error';
  message: string;
}

export interface DeploymentJob {
  id: string;
  batch_id: string;
  project_id: string;
  project_name?: string;
  revision_id: string;
  revision_number?: number;
  cloudflare_account_id: string;
  account_name?: string;
  cf_account_id?: string;
  target_script_name: string;
  environment_name: string;
  mode: 'create-new' | 'update-existing';
  status: DeploymentStatus;
  attempt_count: number;
  max_attempts: number;
  cf_version_id: string | null;
  cf_deployment_id: string | null;
  error_code: string | null;
  error_message: string | null;
  duration_ms: number | null;
  logs: DeploymentLogEntry[];
  initiated_by_name?: string;
  initiated_by_email?: string;
  queued_at: string | null;
  started_at: string | null;
  completed_at: string | null;
  created_at: string;
}

export interface DeploymentBatch {
  id: string;
  project_id: string;
  project_name: string;
  revision_id: string;
  revision_number?: number;
  environment_name: string;
  mode: 'create-new' | 'update-existing';
  status: string;
  is_rollback: number;
  total_jobs: number;
  succeeded_jobs: number;
  failed_jobs: number;
  cancelled_jobs: number;
  initiated_by_name?: string;
  started_at: string | null;
  completed_at: string | null;
  created_at: string;
}

export interface ProjectRevision {
  id: string;
  project_id: string;
  revision_number: number;
  message: string;
  main_module: string;
  compatibility_date: string;
  manifest: Array<{ filePath: string; sizeBytes: number; checksumSha256: string }>;
  r2_snapshot_key: string;
  checksum_sha256: string;
  created_by_name?: string;
  created_at: string;
}

export interface DeploymentVersion {
  id: string;
  project_id: string;
  revision_id: string;
  revision_number: number;
  deployment_id: string;
  cloudflare_account_id: string;
  account_name: string;
  cf_account_id: string;
  script_name: string;
  cf_version_id: string | null;
  cf_deployment_id: string | null;
  r2_snapshot_key: string;
  configSnapshot: Record<string, unknown>;
  is_active: number;
  deployed_by_name?: string;
  created_at: string;
}

export interface OverviewMetrics {
  totalAccounts: number;
  connectedAccounts: number;
  disconnectedAccounts: number;
  syncErrorAccounts: number;
  totalWorkers: number;
  totalProjects: number;
  totalDeployments: number;
  successfulDeployments: number;
  failedDeployments: number;
  runningDeployments: number;
  avgDurationMs: number;
  retryAttempts: number;
  failedAttempts: number;
}

export interface TeamMember {
  id: string;
  user_id: string;
  role: Role;
  created_at: string;
  email: string;
  full_name: string;
  last_login_at: string | null;
  mfa_enabled: number;
}

export interface ProxyHeaderPolicy {
  forwardAuthorization: boolean;
  forwardCookies: boolean;
  addForwardedHost: boolean;
}

export interface ProxyZone {
  id: string;
  name: string;
  status: string;
}

export interface ProxyZoneRoute {
  id: string;
  pattern: string;
  script: string | null;
  dependentMappingsCount: number;
}

export interface ProxyMapping {
  id: string;
  organization_id: string;
  primary_cloudflare_account_id: string;
  primary_account_name: string;
  primary_cf_account_id: string;
  primary_zone_id: string;
  primary_zone_name: string;
  proxy_worker_script_name: string;
  public_hostname: string;
  route_pattern: string;
  route_id: string | null;
  route_status: 'active' | 'pending' | 'error' | 'removed';
  secondary_cloudflare_account_id: string;
  secondary_account_name: string;
  secondary_cf_account_id: string;
  worker_project_id: string | null;
  project_name: string | null;
  secondary_worker_script_name: string;
  upstream_worker_url: string;
  status: 'active' | 'disabled' | 'pending' | 'error';
  operation_status?: string;
  health_status: 'healthy' | 'unhealthy' | 'unknown';
  health_check_path: string;
  last_health_check_at: string | null;
  last_health_latency_ms: number | null;
  last_health_error: string | null;
  headerPolicy: ProxyHeaderPolicy;
  gatewayPolicy?: ProxyGatewayPolicyView;
  deployment_step_error: string | null;
  created_at: string;
  updated_at: string;
}

export interface ProxyGatewayPolicyView {
  rateLimitPerMinute: number | null;
  strictRateLimit?: boolean;
  requireApiKey: boolean;
  apiKeyConfigured: boolean;
  apiKeyHint: string | null;
  requireJwt: boolean;
  jwtConfigured: boolean;
  jwtIssuer?: string | null;
  jwtAudience?: string | null;
  corsEnabled: boolean;
  corsAllowOrigin: string;
  ipAllowlist: string[];
}

export interface GitTrigger {
  id: string;
  organizationId: string;
  projectId: string;
  projectName: string | null;
  projectSlug: string | null;
  provider: string;
  repoFullName: string;
  branchPattern: string;
  environmentName: string;
  deployMode: 'create-new' | 'update-existing';
  targetAccountIds: string[];
  scriptNameOverride: string | null;
  webhookToken: string;
  webhookPath: string;
  secretConfigured: boolean;
  enabled: boolean;
  lastTriggeredAt: string | null;
  lastCommitSha: string | null;
  lastBatchId: string | null;
  deliveryCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface GitWebhookDelivery {
  id: string;
  trigger_id: string;
  repo_full_name: string;
  project_name: string;
  delivery_id: string | null;
  event_type: string;
  branch: string | null;
  commit_sha: string | null;
  commit_message: string | null;
  pusher: string | null;
  status: 'triggered' | 'ignored' | 'rejected' | 'failed';
  batch_id: string | null;
  error_message: string | null;
  created_at: string;
}

export interface CanaryRollout {
  id: string;
  organization_id: string;
  project_id: string | null;
  project_name: string | null;
  cloudflare_account_id: string;
  account_name: string;
  cf_account_id: string;
  script_name: string;
  stable_version_id: string;
  canary_version_id: string;
  canary_percentage: number;
  status: 'active' | 'promoted' | 'rolled_back' | 'failed';
  auto_rollback_enabled: number;
  error_threshold_percent: number;
  linked_proxy_mapping_id: string | null;
  linked_proxy_hostname: string | null;
  cf_deployment_id: string | null;
  last_evaluated_at: string | null;
  rollback_reason: string | null;
  created_at: string;
  updated_at: string;
}

export interface AccountResourceSummary {
  account: { id: string; accountName: string; cfAccountId: string } | null;
  d1: Array<{ uuid: string; name: string; version?: string; created_at?: string; num_tables?: number; file_size?: number }>;
  r2: Array<{ name: string; creation_date?: string; location?: string }>;
  kv: Array<{ id: string; title: string; supports_url_encoding?: boolean }>;
  queues: Array<{ queue_id: string; queue_name: string; created_on?: string; producers_total_count?: number; consumers_total_count?: number }>;
  durableObjects?: Array<{ id: string; name: string; script?: string; class?: string; use_sqlite?: boolean }>;
  customDomains?: Array<{ id: string; hostname: string; zone_id: string; zone_name: string; service: string }>;
  zones?: Array<{ id: string; name: string; status: string }>;
  errors: Record<string, string>;
}

export interface WorkerAnalyticsResponse {
  account: { id: string; accountName: string; cfAccountId: string } | null;
  scriptName: string | null;
  hours: number;
  sinceIso: string;
  untilIso: string;
  summary: {
    requests: number;
    errors: number;
    errorRatePercent: number;
    subrequests: number;
    cpuTimeP99Us: number;
    durationP99Us: number;
  };
  proxyTelemetry: {
    totalRequests: number;
    okRequests: number;
    errorRequests: number;
    avgLatencyMs: number;
  };
  buckets: Array<{
    datetimeHour: string;
    scriptName: string;
    status: string;
    requests: number;
    errors: number;
    subrequests: number;
    cpuTimeP50Us: number;
    cpuTimeP99Us: number;
    durationP50Us: number;
    durationP99Us: number;
  }>;
  graphqlError: string | null;
}

export interface TailFilterOptions {
  status?: 'all' | 'ok' | 'error';
  level?: 'all' | 'error' | 'warn' | 'info';
  search?: string;
}

export interface WorkerTailSession {
  id: string;
  cloudflare_account_id: string;
  account_name: string;
  cf_account_id?: string;
  project_id?: string | null;
  script_name: string;
  cf_tail_id: string;
  tail_url: string;
  stream_path?: string;
  stream_mode?: string;
  max_duration_seconds?: number;
  filters?: TailFilterOptions;
  expires_at: string;
  status: 'active' | 'closed' | 'expired';
  events_streamed?: number;
  last_activity_at?: string | null;
  closed_at?: string | null;
  last_error?: string | null;
  created_at: string;
}

export interface AlertWebhook {
  id: string;
  name: string;
  provider: 'slack' | 'discord' | 'webhook';
  target_url: string;
  signingSecretConfigured: boolean;
  events: string[];
  enabled: boolean;
  last_triggered_at: string | null;
  last_status_code: number | null;
  last_error: string | null;
  created_at: string;
}

export interface AlertDelivery {
  id: string;
  webhook_id: string;
  webhook_name: string;
  provider: 'slack' | 'discord' | 'webhook';
  event_type: string;
  title: string;
  status: 'sent' | 'failed';
  http_status: number | null;
  error_message: string | null;
  created_at: string;
}

export interface ProxyOverviewStats {
  totalMappings: number;
  activeMappings: number;
  disabledMappings: number;
  errorMappings: number;
  healthyMappings: number;
  unhealthyMappings: number;
  primaryAccountsCount: number;
  secondaryAccountsCount: number;
  activeWildcardRoutes: number;
  totalRequests?: number;
  successfulRequests?: number;
  failedRequests?: number;
  avgLatencyMs?: number;
  upstreamErrorRate?: number;
}

export interface ProxyOperationStepRecord {
  step: string;
  status: 'completed' | 'failed' | 'skipped' | 'running';
  message: string;
  timestamp: string;
}

export interface ProxyOperationRecord {
  id: string;
  mapping_id?: string;
  public_hostname?: string;
  secondary_worker_script_name?: string;
  action: string;
  operation_status: string;
  steps: ProxyOperationStepRecord[];
  createdResources?: Record<string, unknown>;
  error_message: string | null;
  started_at: string;
  completed_at: string | null;
  created_at?: string;
}

export interface ProxyHealthCheckRecord {
  id: string;
  health_status: 'healthy' | 'unhealthy' | 'unknown' | 'disabled';
  http_status: number | null;
  latency_ms: number;
  error_message: string | null;
  checked_at: string;
}

export interface ProxyRouteRecord {
  id: string;
  primary_cloudflare_account_id: string;
  primary_account_name: string;
  zone_id: string;
  zone_name: string;
  cf_route_id: string;
  pattern: string;
  script_name: string;
  status: string;
  dependent_mappings_count: number;
  created_at: string;
}

export interface ProxyHostnameMetric {
  public_hostname: string;
  totalRequests: number;
  successfulRequests: number;
  failedRequests: number;
  avgLatencyMs: number | null;
}

export interface ProxyUpstreamMetric {
  upstream_hostname: string;
  totalRequests: number;
  successfulRequests: number;
  failedRequests: number;
  avgLatencyMs: number | null;
}

export interface DnsCheckResult {
  inspected: boolean;
  permissionGranted: boolean;
  hostname: string;
  zoneName: string;
  hasProxiedRecord: boolean;
  records: Array<{ id: string; type: string; name: string; content: string; proxied: boolean }>;
  guidance: string;
}

export interface ProxyLogEntry {
  id: string;
  mapping_id: string | null;
  correlation_id: string;
  public_hostname: string;
  http_method: string;
  request_path: string;
  upstream_hostname: string | null;
  response_status: number;
  latency_ms: number;
  error_category: string | null;
  error_message: string | null;
  created_at: string;
}

export interface WorkspaceNotification {
  id: string;
  severity: 'error' | 'warning' | 'info';
  category: 'deployment' | 'account' | 'proxy' | 'canary' | 'alert' | 'incident';
  title: string;
  message: string;
  targetTab: string;
  timestamp: string;
}

export interface DeploymentRequirementCheck {
  id: string;
  label: string;
  category: 'source' | 'bindings' | 'accounts' | 'runtime';
  status: 'pass' | 'warn' | 'fail';
  detail: string;
  remediation?: string;
}

export interface DeploymentPreflightTarget {
  cloudflareAccountId: string;
  accountName: string;
  alias?: string | null;
  cfAccountId: string;
  targetScriptName: string;
  resolvedMode: 'create-new' | 'update-existing';
  ready: boolean;
  issue?: string;
}

export interface DeploymentPreflightReport {
  projectId: string;
  projectName: string;
  environmentName: string;
  ready: boolean;
  canAutoApproveBindings: boolean;
  checks: DeploymentRequirementCheck[];
  targets: DeploymentPreflightTarget[];
  summary: {
    totalTargets: number;
    readyTargets: number;
    blockedTargets: number;
    passedChecks: number;
    warningChecks: number;
    failedChecks: number;
  };
}

export interface PlatformDeployReadiness {
  ready: boolean;
  checks: Array<{
    id: string;
    label: string;
    status: 'pass' | 'warn' | 'fail';
    detail: string;
    remediation?: string;
  }>;
  deployCommand: string;
  preflightCommand: string;
  cloudflareDeployUrl: string;
}

export type DomainDnsRecordType = 'A' | 'AAAA' | 'CNAME' | 'MX' | 'TXT' | 'NS' | 'SRV' | 'CAA' | 'PTR';

export type DiagnosticCheckState = 'healthy' | 'warning' | 'error' | 'unavailable';

export interface DomainReadinessChecklist {
  dnsConfigured: 'ready' | 'pending' | 'missing' | 'unavailable';
  cloudflareRouteActive: 'ready' | 'pending' | 'not_applicable' | 'unavailable';
  originReachable: 'ready' | 'unreachable' | 'not_applicable' | 'unavailable';
  publicHttpsAvailable: 'ready' | 'pending' | 'unreachable' | 'unavailable';
}

export interface DomainDiagnosticCheck {
  key: 'zone' | 'nameservers' | 'dns' | 'ssl' | 'routing' | 'origin_http' | 'public_https';
  label: string;
  status: DiagnosticCheckState;
  summary: string;
  details?: Record<string, unknown>;
}

export interface DomainDiagnosticsReport {
  zoneId: string;
  zoneName: string;
  hostname: string;
  checkedAt: string;
  overallStatus: DiagnosticCheckState;
  readiness: DomainReadinessChecklist;
  checks: DomainDiagnosticCheck[];
}

export interface DomainOverviewItem {
  zoneId: string;
  domainName: string;
  accountId: string;
  accountName: string;
  cfAccountId: string;
  zoneStatus: string;
  zoneType: string;
  paused: boolean;
  nameservers: string[];
  originalNameservers: string[];
  sslStatus: string;
  sslMode: string | null;
  sslAvailable: boolean;
  registrarManagedNotice: string;
  cloudflareManaged: boolean;
  clareosConnected: boolean;
  cloudflareProxied: boolean;
  connectedAppsCount: number;
  customDomainsCount: number;
  proxyMappingsCount: number;
  lastCheckedAt: string | null;
  lastHealthStatus: DiagnosticCheckState | null;
}

export interface DnsRecordItem {
  id: string;
  type: DomainDnsRecordType;
  name: string;
  content: string;
  ttl?: number;
  proxied?: boolean;
  proxiable?: boolean;
  priority?: number;
  comment?: string;
  data?: {
    service?: string;
    proto?: string;
    name?: string;
    priority?: number;
    weight?: number;
    port?: number;
    target?: string;
    flags?: number;
    tag?: string;
    value?: string;
  };
  modified_on?: string;
}

export interface DomainMappingItem {
  id: string;
  cloudflare_account_id: string;
  cf_zone_id: string;
  zone_name: string;
  hostname: string;
  route_pattern: string;
  destination_type: 'clareos_app' | 'external_origin' | 'dns_only';
  project_id: string | null;
  target_account_id: string | null;
  target_script_name: string | null;
  cf_custom_domain_id: string | null;
  cf_route_id: string | null;
  dns_record_id: string | null;
  dns_record_type: string | null;
  dns_record_content: string | null;
  proxied: boolean;
  status: 'active' | 'pending' | 'warning' | 'error' | 'disabled';
  last_verified_at: string | null;
  lastDiagnostics: DomainDiagnosticsReport | null;
  created_at: string;
}

export interface DomainDetailsResponse {
  account: {
    id: string;
    accountName: string;
    cfAccountId: string;
  };
  zone: {
    id: string;
    name: string;
    status: string;
    type: string;
    paused: boolean;
    nameservers: string[];
    originalNameservers: string[];
    activatedOn: string | null;
    planName: string | null;
  };
  ownershipLayers: {
    registrarManaged: { active: boolean; label: string; detail: string };
    cloudflareManaged: { active: boolean; label: string; detail: string };
    clareosConnected: { active: boolean; label: string; count: number };
    cloudflareProxied: { active: boolean; label: string; proxiedRecordCount: number };
  };
  ssl: {
    available: boolean;
    mode: string | null;
    certificateStatus: string | null;
    universalSslEnabled: boolean | null;
    reason?: string;
  };
  recordsAvailable: boolean;
  recordsError: string | null;
  records: DnsRecordItem[];
  routesAvailable: boolean;
  routesError: string | null;
  workerRoutes: Array<{ id: string; pattern: string; script?: string }>;
  customDomains: Array<{ id: string; hostname: string; zone_id: string; zone_name: string; service: string }>;
  mappings: DomainMappingItem[];
  proxyMappings: Array<{
    id: string;
    public_hostname: string;
    route_pattern: string;
    secondary_worker_script_name: string;
    upstream_worker_url: string;
    status: string;
    health_status: string;
  }>;
  instructions: {
    registrarNotice: string;
    activationState: string;
    nameservers: string[];
    originalNameservers: string[];
    steps: string[];
  };
  lastDiagnostics: DomainDiagnosticsReport | null;
}

export interface DomainConnectionPlan {
  canApply: boolean;
  requiresZoneCreation: boolean;
  account: { id: string; accountName: string; cfAccountId: string };
  zone: { id: string | null; name: string; status: string; nameServers: string[] };
  hostname: string;
  destinationType: 'clareos_app' | 'external_origin' | 'dns_only';
  destinationSummary: string;
  proposedChanges: Array<{
    step: number;
    action: string;
    summary: string;
    record?: { type: string; name: string; content: string; proxied: boolean; ttl: number };
    target?: string;
  }>;
  conflicts: Array<{
    kind: string;
    message: string;
    existingRecordId?: string;
    existingType?: string;
    existingName?: string;
    existingContent?: string;
    resolutions: string[];
  }>;
  warnings: string[];
  targetDetails: {
    projectId: string | null;
    targetAccountId: string | null;
    targetScriptName: string | null;
    workersDevHost: string | null;
    connectionMode: 'custom_domain' | 'cname_workers_dev' | 'worker_route' | null;
    originType: 'A' | 'AAAA' | 'CNAME' | null;
    originTarget: string | null;
    proxied: boolean;
    ttl: number;
    routePattern: string;
  };
}

export type SecurityPostureStatus =
  | 'protected'
  | 'partially_configured'
  | 'not_configured'
  | 'unavailable'
  | 'configuration_error';

export type SecurityCenterSection =
  | 'overview'
  | 'firewall'
  | 'ip_country'
  | 'events'
  | 'access'
  | 'turnstile'
  | 'configuration';

export interface SecurityPillarPosture {
  key: 'waf' | 'ip_country' | 'events' | 'access' | 'turnstile';
  title: string;
  status: SecurityPostureStatus;
  summary: string;
  detail: string;
  targetSection: Exclude<SecurityCenterSection, 'overview'>;
  nextActionLabel?: string;
  metrics?: Record<string, string | number | boolean | null>;
}

export interface SecurityPostureReport {
  account: {
    id: string;
    accountName: string;
    cfAccountId: string;
  };
  zone: {
    id: string;
    name: string;
    status: string;
  } | null;
  checkedAt: string;
  overallStatus: SecurityPostureStatus;
  pillars: SecurityPillarPosture[];
  capabilities: {
    wafAvailable: boolean;
    firewallRulesAvailable: boolean;
    securityEventsAvailable: boolean;
    accessAvailable: boolean;
    turnstileAvailable: boolean;
  };
  nextSteps: Array<{
    section: Exclude<SecurityCenterSection, 'overview'>;
    title: string;
    reason: string;
  }>;
}

export interface WafCustomRuleItem {
  id?: string;
  expression: string;
  action: 'block' | 'managed_challenge' | 'js_challenge' | 'challenge' | 'log' | 'skip';
  description?: string;
  enabled?: boolean;
}

export interface WafExpressionValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
  fieldsUsed: string[];
  complexity: 'simple' | 'moderate' | 'complex';
}

export interface WafRulesetsResponse {
  accountRulesets: Array<{ id?: string; name?: string; kind?: string; phase?: string; description?: string }>;
  zoneRulesets: Array<{ id?: string; name?: string; kind?: string; phase?: string; description?: string }>;
  managedRulesets: {
    entrypoint: { id?: string | null; phase?: string; rules?: Array<{ id?: string; description?: string; enabled?: boolean; action?: string }> } | null;
    zoneRulesets: Array<{ id?: string; name?: string; kind?: string; phase?: string; description?: string }>;
    available: boolean;
    unavailableReason: string | null;
  };
  customRuleset: {
    id?: string | null;
    phase?: string;
    rules?: WafCustomRuleItem[];
  } | null;
  availability: {
    accountRulesetsAvailable: boolean;
    accountRulesetsReason: string | null;
    zoneRulesetsAvailable: boolean;
    zoneRulesetsReason: string | null;
    customRulesetAvailable: boolean;
    customRulesetReason: string | null;
    managedRulesetsAvailable: boolean;
    managedRulesetsReason: string | null;
  };
}

export interface SecurityFirewallRuleItem {
  id: string;
  mode: 'block' | 'challenge' | 'whitelist' | 'js_challenge' | 'managed_challenge' | string;
  configuration?: { target?: string; value?: string };
  notes?: string;
  created_on?: string;
  modified_on?: string;
}

export interface SecurityEventEntry {
  action: string;
  category: string;
  clientCountryName: string;
  clientIP: string;
  clientRequestHTTPMethodName: string;
  clientRequestPath: string;
  datetime: string;
  rayName: string;
  ruleId: string;
  source: string;
  zoneId?: string;
  zoneName?: string;
}

export interface SecurityAccessAppItem {
  id: string;
  name: string;
  domain: string;
  type?: string;
  aud?: string;
  session_duration?: string;
  allowed_idps?: string[];
  verificationStatus?: SecurityPostureStatus;
  verifiedPolicyCount?: number | null;
  verificationIssues?: string[];
  lastVerifiedAt?: string | null;
}

export interface SecurityAccessPolicyItem {
  id: string;
  name: string;
  decision: 'allow' | 'deny' | 'non_identity' | 'bypass' | string;
  precedence?: number;
  include?: Array<Record<string, unknown>>;
  exclude?: Array<Record<string, unknown>>;
  require?: Array<Record<string, unknown>>;
}

export interface SanitizedIdentityProviderItem {
  id: string;
  name: string;
  type: string;
  hasClientSecret: boolean;
  hasScimSecret: boolean;
  scimEnabled: boolean;
  configuredSummary: Record<string, string | boolean>;
}

export interface TurnstileWidgetSummary {
  sitekey: string;
  name: string;
  mode: 'managed' | 'invisible' | 'non-interactive' | string;
  domains: string[];
  bot_fight_mode?: boolean;
  created_on?: string;
  modified_on?: string;
  secretConfigured?: boolean;
}

export interface TurnstileOrgConfigPublic {
  enabled: boolean;
  siteKey: string;
  secretConfigured: boolean;
  allowedHostnames: string[];
  enforceOnLogin: boolean;
  enforceOnRegister: boolean;
  lastVerifiedAt: string | null;
  lastVerifyStatus: string | null;
  lastVerifyMessage: string | null;
  updatedAt: string | null;
  envConfigured: boolean;
  envSiteKey: string | null;
}

export type CloudflareAiSection =
  | 'overview'
  | 'workers_ai'
  | 'gateways'
  | 'providers'
  | 'analytics'
  | 'playground';

export interface CloudflareAiOverviewReport {
  account: {
    id: string;
    accountName: string;
    cfAccountId: string;
  };
  workersAi: {
    available: boolean;
    status: 'available' | 'permission_denied' | 'unavailable';
    reason: string | null;
    checkedAt: string;
    sampleModelsCount: number;
    permissionsHint: string | null;
  };
  aiGateway: {
    available: boolean;
    reason: string | null;
    gatewayCount: number;
  };
  platformAssistant: {
    geminiConfigured: boolean;
    orgAiEnabled: boolean;
    dailyUsage: {
      requests: number;
      requestLimit: number;
      inputChars: number;
      charLimit: number;
    };
  };
  providers: {
    configuredCount: number;
    supportedCount: number;
  };
  gatewayProfilesSummary: Record<string, number>;
}

export interface WorkersAiModelItem {
  id: string;
  name: string;
  description: string;
  taskName?: string | null;
  task: { id: string | null; name: string; description: string } | null;
  tags: string[];
  properties: Array<{ property_id: string; value: unknown }>;
}

export interface AiGatewayProfileDesiredConfig {
  collectLogs: boolean;
  cacheInvalidateOnUpdate: boolean;
  cacheTtl: number | null;
  rateLimitingInterval: number | null;
  rateLimitingLimit: number | null;
  rateLimitingTechnique: 'fixed' | 'sliding';
  authentication?: boolean;
  retryPolicy?: {
    maxRetries: number;
    backoffMs: number;
  };
  routingNotes?: string;
}

export interface ManagedAiGatewayItem {
  id: string;
  source: 'cloudflare' | 'clareos_and_cloudflare' | 'clareos_only';
  syncStatus: 'saved_only' | 'applied' | 'drift' | 'error' | 'cloudflare_only';
  cloudflare: {
    id: string;
    collect_logs: boolean;
    cache_invalidate_on_update: boolean;
    cache_ttl: number | null;
    rate_limiting_interval: number | null;
    rate_limiting_limit: number | null;
    rate_limiting_technique: 'fixed' | 'sliding';
    authentication?: boolean;
    created_at?: string;
    modified_at?: string;
  } | null;
  savedConfig: AiGatewayProfileDesiredConfig | null;
  appliedConfig: AiGatewayProfileDesiredConfig | null;
  lastAppliedAt: string | null;
  lastVerifiedAt: string | null;
  lastError: string | null;
}

export interface AiGatewayProviderMeta {
  id:
    | 'workers-ai'
    | 'openai'
    | 'anthropic'
    | 'google-ai-studio'
    | 'groq'
    | 'mistral'
    | 'cohere'
    | 'perplexity'
    | 'azure-openai'
    | 'aws-bedrock'
    | 'custom';
  displayName: string;
  description: string;
  authMethods: Array<'api_key' | 'cf_account_token' | 'header_token'>;
  requiresBaseUrl: boolean;
  supportsDirectVerification: boolean;
  gatewaySlug: string;
  docsHint: string;
}

export interface AiProviderCredentialPublic {
  id: string;
  provider: AiGatewayProviderMeta['id'];
  providerDisplayName: string;
  label: string;
  gatewayId: string | null;
  authMethod: 'api_key' | 'cf_account_token' | 'header_token';
  baseUrl: string | null;
  configured: boolean;
  lastVerifiedAt: string | null;
  lastVerifyStatus: 'verified' | 'failed' | 'unverified' | 'unsupported';
  lastVerifyMessage: string | null;
  supportsDirectVerification: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AiGatewayLogEntry {
  id: string;
  cached: boolean;
  created_at: string;
  duration: number | null;
  model: string;
  path: string;
  provider: string;
  success: boolean;
  tokens_in: number | null;
  tokens_out: number | null;
  cost: number | null;
  status_code: number | null;
  model_type: string | null;
  request_type: string | null;
  error_message?: string | null;
}

export interface AiGatewayAnalyticsSummary {
  gatewayId: string;
  hours: number;
  sinceIso: string;
  untilIso: string;
  logsAvailable: boolean;
  unavailableReason: string | null;
  metrics: {
    requestCount: number;
    successCount: number;
    failureCount: number;
    successRatePercent: number | null;
    cacheHits: number;
    cacheMisses: number;
    cacheHitRatePercent: number | null;
    avgDurationMs: number | null;
    p95DurationMs: number | null;
    totalTokensIn: number | null;
    totalTokensOut: number | null;
    totalTokens: number | null;
    tokenMetricsAvailable: boolean;
    totalCost: number | null;
    estimatedCostUsd: number | null;
    costMetricsAvailable: boolean;
  };
  byProvider: Array<{
    provider: string;
    requests: number;
    successCount: number;
    failureCount: number;
    cacheHits: number;
    avgDurationMs: number | null;
  }>;
  byModel: Array<{
    model: string;
    provider: string;
    requests: number;
    successCount: number;
    failureCount: number;
    avgDurationMs: number | null;
  }>;
  errorCategories: Array<{
    category: string;
    count: number;
  }>;
  recentLogs: AiGatewayLogEntry[];
}

export interface AiWorkflowProposalItem {
  id: string;
  domain: 'dns' | 'proxy' | 'security' | 'worker' | 'deployment' | 'ai_gateway';
  title: string;
  summary: string;
  actionType:
    | 'advisory_only'
    | 'create_dns_record'
    | 'update_dns_record'
    | 'create_waf_custom_rule'
    | 'create_firewall_access_rule'
    | 'update_ai_gateway';
  requiredPermission: PermissionKey | null;
  target: Record<string, unknown>;
  parameters: Record<string, unknown>;
  validationStatus: 'valid' | 'invalid';
  validationErrors: string[];
  validationWarnings: string[];
  status: 'proposed' | 'executed' | 'rejected' | 'failed';
  executedResult: unknown;
  createdAt: string;
  confirmedAt: string | null;
  executedAt: string | null;
}

export type WranglerFormat = 'toml' | 'jsonc';

export interface WranglerRouteConfig {
  pattern: string;
  zone_name?: string;
  zone_id?: string;
  custom_domain?: boolean;
}

export interface WranglerD1Binding {
  binding: string;
  database_name?: string;
  database_id?: string;
  preview_database_id?: string;
}

export interface WranglerKvBinding {
  binding: string;
  id?: string;
  preview_id?: string;
}

export interface WranglerR2Binding {
  binding: string;
  bucket_name?: string;
  preview_bucket_name?: string;
}

export interface WranglerDoBinding {
  name: string;
  class_name: string;
  script_name?: string;
  environment?: string;
}

export interface WranglerDoMigration {
  tag: string;
  new_classes?: string[];
  new_sqlite_classes?: string[];
  renamed_classes?: Array<{ from: string; to: string }>;
  deleted_classes?: string[];
}

export interface WranglerQueueProducer {
  binding: string;
  queue: string;
  delivery_delay?: number;
}

export interface WranglerQueueConsumer {
  queue: string;
  max_batch_size?: number;
  max_batch_timeout?: number;
  max_retries?: number;
  dead_letter_queue?: string;
  retry_delay?: number;
}

export interface WranglerServiceBinding {
  binding: string;
  service: string;
  environment?: string;
}

export interface WranglerBuildConfig {
  command?: string;
  cwd?: string;
  watch_dir?: string | string[];
}

export interface WranglerAssetsConfig {
  directory?: string;
  binding?: string;
  html_handling?: string;
  not_found_handling?: string;
  run_worker_first?: boolean | string[];
}

export interface NormalizedWranglerConfig {
  format: WranglerFormat;
  name: string | null;
  main: string | null;
  compatibility_date: string | null;
  compatibility_flags: string[];
  observability_enabled: boolean | null;
  account_id: string | null;
  routes: WranglerRouteConfig[];
  custom_domains: string[];
  d1_databases: WranglerD1Binding[];
  kv_namespaces: WranglerKvBinding[];
  r2_buckets: WranglerR2Binding[];
  durable_objects: WranglerDoBinding[];
  migrations: WranglerDoMigration[];
  queues_producers: WranglerQueueProducer[];
  queues_consumers: WranglerQueueConsumer[];
  services: WranglerServiceBinding[];
  vars: Record<string, string>;
  secret_names: string[];
  build: WranglerBuildConfig | null;
  assets: WranglerAssetsConfig | null;
  environments: Record<string, unknown>;
  preservedUnknown: Record<string, unknown>;
}

export interface WranglerValidationIssue {
  severity: 'error' | 'warning';
  path: string;
  title: string;
  message: string;
  suggestion?: string;
}

export interface WranglerValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
  issues: WranglerValidationIssue[];
}

export interface WranglerDiffSummary {
  changed: boolean;
  addedLines: number;
  removedLines: number;
  hunks: Array<{ type: 'context' | 'add' | 'remove'; text: string }>;
}

export interface WranglerFieldSupportEntry {
  field: string;
  label: string;
  parsed: boolean;
  validated: boolean;
  persisted: boolean;
  deploymentBehavior: 'applied_on_upload' | 'explicit_sync' | 'build_runner_or_cli' | 'saved_only';
  note: string;
}

export interface BindingDiagnosticItem {
  bindingId: string | null;
  bindingName: string;
  bindingType: string;
  environmentName: string;
  cloudflareAccountId: string | null;
  resourceId: string | null;
  status: 'valid' | 'unlinked' | 'missing_resource' | 'duplicate' | 'warning';
  message: string;
  suggestion?: string;
}

export interface DiscoveredAccountResources {
  account: { id: string; accountName: string; cfAccountId: string };
  d1: Array<{ uuid: string; name: string; version?: string; created_at?: string }>;
  kv: Array<{ id: string; title: string }>;
  r2: Array<{ name: string; creation_date?: string; location?: string }>;
  queues: Array<{ queue_id: string; queue_name: string }>;
  durableObjects: Array<{ id: string; name: string; script?: string; class?: string; use_sqlite?: boolean }>;
  workers: Array<{ id: string; modified_on?: string }>;
  zones: Array<{ id: string; name: string; status: string }>;
  customDomains: Array<{ id?: string; hostname?: string; service?: string; zone_name?: string }>;
  permissionProbe: unknown;
  discoveryErrors: Record<string, string>;
}

export interface ProvisioningSelectionOverride {
  action: 'use_existing' | 'create_new' | 'skip';
  selectedResourceId?: string;
  desiredName?: string;
}

export interface ProvisioningResourceItem {
  bindingName: string;
  bindingType:
    | 'd1'
    | 'kv_namespace'
    | 'r2_bucket'
    | 'queue'
    | 'secret_text'
    | 'plain_text'
    | 'durable_object_namespace'
    | 'service';
  status: 'existing' | 'missing_to_create' | 'manual_action_required' | 'skipped';
  actionSelected?: 'use_existing' | 'create_new' | 'skip';
  desiredName: string;
  resolvedResourceId: string | null;
  resolvedResourceName: string | null;
  reason: string;
  availableOptions?: Array<{ id: string; name: string }>;
}

export interface AccountProvisioningPlan {
  cloudflareAccountId: string;
  cfAccountId: string;
  accountName: string;
  targetScriptName: string;
  environmentName: string;
  permissionProbe: unknown;
  missingPermissions: Array<{ service: string; label: string; state: string }>;
  items: ProvisioningResourceItem[];
  missingCount: number;
}

export interface ProvisioningVerificationEntry {
  bindingName: string;
  bindingType: string;
  resourceId: string;
  resourceName: string;
  verified: boolean;
  verificationMethod: string;
  detail: string;
}

export interface BuildManifestInspection {
  hasPackageJson: boolean;
  packageName: string | null;
  packageManager: 'npm' | 'pnpm' | 'yarn' | 'bun' | 'unknown';
  lockfileDetected: string | null;
  scripts: Record<string, string>;
  dependencies: Record<string, string>;
  devDependencies: Record<string, string>;
  configuredBuildCommand: string | null;
  suggestedBuildCommand: string | null;
  configuredCwd: string | null;
  configuredAssetsDirectory: string | null;
  hasTypeScriptConfig: boolean;
  requiresExternalBuild: boolean;
  readiness: 'ready_pre_built' | 'needs_runner' | 'runner_ready';
  blockers: string[];
  warnings: string[];
}

export interface BuildRunnerPublicConfig {
  configured: boolean;
  runnerType: 'external_webhook' | 'github_actions' | null;
  webhookUrl: string | null;
  githubRepo: string | null;
  githubWorkflowId: string | null;
  githubRef: string | null;
  tokenConfigured: boolean;
  updatedAt: string | null;
}

export interface BuildRunRecord {
  id: string;
  projectId: string;
  environmentName: string;
  runnerType: 'external_webhook' | 'github_actions' | 'none';
  status: 'planned' | 'approved' | 'queued' | 'running' | 'succeeded' | 'failed' | 'cancelled' | 'runner_unavailable';
  packageManager: string | null;
  buildCommand: string | null;
  outputDirectory: string | null;
  detectedScripts: Record<string, string>;
  plan: Record<string, unknown>;
  logs: Array<{ timestamp: string; level: 'info' | 'warn' | 'error'; message: string }>;
  externalRunId: string | null;
  externalRunUrl: string | null;
  errorMessage: string | null;
  approvedAt: string | null;
  startedAt: string | null;
  completedAt: string | null;
  timeoutAt: string | null;
  createdAt: string;
}

export interface WranglerWorkspaceResponse {
  project: {
    id: string;
    name: string;
    slug: string;
    mainModule: string;
    compatibilityDate: string;
  };
  environmentName: string;
  cloudflareAccountId: string | null;
  normalized: NormalizedWranglerConfig;
  renderedText: string;
  renderedToml: string;
  renderedJsonc: string;
  validation: WranglerValidationResult;
  syncState: {
    status: 'saved_only' | 'deployed' | 'drift';
    lastSavedAt: string | null;
    lastDeployedAt: string | null;
    savedVsDeployedDiff: WranglerDiffSummary | null;
  };
  dependencyDetection: {
    referencedEnvBindings: string[];
    cloudflareBuiltins: string[];
    requiredCapabilities: string[];
    missingDeclaredBindings: string[];
    declaredBindings: Array<{ bindingName: string; bindingType: string; resourceId: string | null }>;
    warnings: string[];
  };
  bindingDiagnostics: BindingDiagnosticItem[];
  fieldSupportMatrix: WranglerFieldSupportEntry[];
  manifest: BuildManifestInspection;
  runnerConfig: BuildRunnerPublicConfig;
  recentBuildRuns: BuildRunRecord[];
  recentProvisioningRuns: Array<{
    id: string;
    cloudflareAccountId: string;
    environmentName: string;
    status: string;
    results: Record<string, unknown>;
    verifications: Record<string, unknown>;
    createdAt: string;
    completedAt: string | null;
  }>;
  repoConfigFiles: Array<{
    filePath: string;
    format: WranglerFormat;
    sizeBytes: number;
  }>;
}

export type ReadinessStatus =
  | 'ready'
  | 'needs_attention'
  | 'blocked'
  | 'not_configured'
  | 'verification_unavailable';

export type WebsiteHealthStatus = 'succeeded' | 'failed' | 'unavailable' | 'not_run';

export type OnboardingWorkflowStatus = 'in_progress' | 'completed' | 'paused';

export type OnboardingStepKey =
  | 'create_connect_app'
  | 'git_repository'
  | 'cloudflare_account'
  | 'inspect_config'
  | 'resources_bindings'
  | 'domain_routing'
  | 'validate_readiness'
  | 'review_plan'
  | 'confirm_deployment'
  | 'verify_deployment';

export type OnboardingStepState =
  | 'completed'
  | 'in_progress'
  | 'required'
  | 'optional'
  | 'blocked'
  | 'unverified'
  | 'skipped';

export interface PlainLanguageTranslation {
  message: string;
  recoverySteps: string[];
}

export interface SiteAppReadinessItem {
  pillar:
    | 'configuration'
    | 'bindings'
    | 'account_access'
    | 'build'
    | 'deployment'
    | 'domain_routing'
    | 'security'
    | 'monitoring_health';
  label: string;
  status: ReadinessStatus;
  summary: string;
  detail: string;
  recoveryGuidance: string | null;
  actionLabel?: string;
  actionTarget?: string;
}

export interface SiteAppReadinessReport {
  projectId: string;
  projectName: string;
  environmentName: string;
  overallStatus: ReadinessStatus;
  checkedAt: string;
  counts: {
    ready: number;
    needsAttention: number;
    blocked: number;
    notConfigured: number;
    verificationUnavailable: number;
    total: number;
  };
  items: SiteAppReadinessItem[];
}

export interface SiteAppCandidateUrl {
  url: string;
  sourceType: 'custom_domain' | 'workers_dev' | 'proxy' | 'route' | 'manual';
  label: string;
  accountId?: string | null;
  zoneId?: string | null;
  mappingId?: string | null;
}

export type MonitoringState =
  | 'not_configured'
  | 'not_yet_checked'
  | 'healthy'
  | 'degraded'
  | 'failed'
  | 'unavailable';

export type IncidentSeverity = 'critical' | 'warning' | 'info';
export type IncidentStatus = 'open' | 'acknowledged' | 'investigating' | 'resolved';

export interface ApplicationMonitoringConfigRecord {
  id: string;
  organizationId: string;
  projectId: string;
  projectName?: string;
  projectSlug?: string;
  enabled: boolean;
  intervalSeconds: number;
  targetUrl: string | null;
  sourceType: 'custom_domain' | 'workers_dev' | 'proxy' | 'route' | 'manual';
  expectedStatusMin: number;
  expectedStatusMax: number;
  expectedBodySubstring: string | null;
  latencyDegradedMs: number;
  failureThreshold: number;
  recoveryThreshold: number;
  notifyOnFailure: boolean;
  notifyOnRecovery: boolean;
  notifyEmail: string | null;
  currentState: MonitoringState;
  consecutiveFailures: number;
  consecutiveSuccesses: number;
  lastCheckAt: string | null;
  lastSuccessAt: string | null;
  lastFailureAt: string | null;
  lastRecoveredAt: string | null;
  lastHttpStatus: number | null;
  lastLatencyMs: number | null;
  lastTlsStatus: string | null;
  lastTlsExpiresAt: string | null;
  lastDnsStatus: string | null;
  lastError: string | null;
  updatedAt: string;
  createdAt: string;
}

export interface MonitoringIncidentEventRecord {
  id: string;
  incidentId: string;
  eventType:
    | 'opened'
    | 'failure_recorded'
    | 'degraded_recorded'
    | 'recovered'
    | 'status_changed'
    | 'notification_sent'
    | 'notification_failed'
    | 'note_added'
    | 'ai_explanation_generated';
  message: string;
  metadata: Record<string, unknown>;
  actorUserId: string | null;
  actorName: string | null;
  actorEmail: string | null;
  createdAt: string;
}

export interface MonitoringIncidentRecord {
  id: string;
  organizationId: string;
  projectId: string | null;
  projectName: string | null;
  projectSlug: string | null;
  fingerprint: string;
  title: string;
  summary: string;
  severity: IncidentSeverity;
  status: IncidentStatus;
  triggerSource: 'health_monitor' | 'deployment' | 'proxy' | 'canary' | 'manual';
  targetUrl: string | null;
  relatedDeploymentId: string | null;
  relatedAccountId: string | null;
  failureCount: number;
  consecutiveFailures: number;
  firstSeenAt: string;
  lastSeenAt: string;
  acknowledgedAt: string | null;
  acknowledgedBy: string | null;
  resolvedAt: string | null;
  resolvedBy: string | null;
  resolutionNote: string | null;
  notificationStatus: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
}

export interface UnifiedMonitoringLogEntry {
  id: string;
  timestamp: string;
  source: 'deployment' | 'build' | 'proxy' | 'health_check' | 'incident' | 'audit';
  severity: 'info' | 'warning' | 'error' | 'success';
  projectId: string | null;
  projectName: string | null;
  scriptName: string | null;
  title: string;
  message: string;
  actor: string | null;
  metadata: Record<string, unknown>;
}

export interface ErrorDoctorDiagnosis {
  subjectType: 'incident' | 'application';
  subjectId: string;
  projectId: string | null;
  projectName: string | null;
  generatedAt: string;
  overallStatus: MonitoringState | 'unknown';
  headline: string;
  plainLanguageSummary: string;
  evidence: Array<{
    id: string;
    timestamp: string;
    source: string;
    severity: 'info' | 'warning' | 'error';
    fact: string;
    detail?: string;
  }>;
  hypotheses: Array<{
    confidence: 'high' | 'medium' | 'low';
    title: string;
    reasoning: string;
    supportingEvidence: string[];
  }>;
  systemChecks: Array<{
    key: string;
    label: string;
    status: 'ok' | 'warning' | 'error' | 'unavailable';
    detail: string;
  }>;
  recommendedActions: Array<{
    title: string;
    instruction: string;
    targetTab: 'sites_apps' | 'projects' | 'deployments' | 'domains' | 'monitoring' | 'accounts' | 'security_center';
  }>;
  auditIncluded: boolean;
  securityIncluded: boolean;
  advisoryNotice: string;
}

export interface IncidentAiExplanationResult {
  available: boolean;
  advisoryOnly: true;
  model: string | null;
  reason?: string;
  explanation?: {
    summary: string;
    likelyCauses: string[];
    nextInvestigationSteps: string[];
    cautions: string[];
  };
  generatedAt: string;
}

export interface SiteAppHealthCheckRecord {
  id: string;
  projectId: string;
  targetUrl: string;
  sourceType: 'custom_domain' | 'workers_dev' | 'proxy' | 'route' | 'manual';
  checkStatus: 'succeeded' | 'failed' | 'unavailable';
  httpStatus: number | null;
  responseTimeMs: number | null;
  sslStatus: string | null;
  dnsStatus: string | null;
  routeStatus: string | null;
  errorMessage: string | null;
  diagnostics: Record<string, unknown>;
  isScheduled?: boolean;
  degradedReason?: string | null;
  tlsExpiresAt?: string | null;
  tlsIssuer?: string | null;
  responseBytesRead?: number | null;
  checkedBy: string | null;
  checkedAt: string;
}

export interface SiteAppHealthSummary {
  projectId: string;
  status: WebsiteHealthStatus;
  monitoringState?: MonitoringState;
  statusLabel: string;
  statusExplanation: string;
  latestCheck: SiteAppHealthCheckRecord | null;
  lastSuccessfulCheck: SiteAppHealthCheckRecord | null;
  recentFailures: SiteAppHealthCheckRecord[];
  history: SiteAppHealthCheckRecord[];
  candidateUrls: SiteAppCandidateUrl[];
  monitoringConfig?: ApplicationMonitoringConfigRecord | null;
  activeIncident?: MonitoringIncidentRecord | null;
}

export interface SiteAppOnboardingStep {
  stepNumber: number;
  key: OnboardingStepKey;
  title: string;
  description: string;
  required: boolean;
  status: OnboardingStepState;
  detail: string;
  plainLanguageError: string | null;
  recoveryGuidance: string[];
}

export interface SiteAppOnboardingRecord {
  id: string;
  organizationId: string;
  projectId: string | null;
  appName: string | null;
  status: OnboardingWorkflowStatus;
  currentStep: number;
  skippedSteps: OnboardingStepKey[];
  stepData: Record<string, unknown>;
  lastError: string | null;
  lastErrorTranslated: PlainLanguageTranslation | null;
  createdBy: string | null;
  updatedBy: string | null;
  createdAt: string;
  updatedAt: string;
  completedAt: string | null;
}

export interface SiteAppOnboardingSnapshot {
  record: SiteAppOnboardingRecord | null;
  effectiveStatus: OnboardingWorkflowStatus;
  suggestedNextStep: number;
  completedCount: number;
  totalSteps: number;
  steps: SiteAppOnboardingStep[];
}

export interface SiteAppActivityEvent {
  id: string;
  timestamp: string;
  category: 'application' | 'git' | 'configuration' | 'resources' | 'build' | 'deployment' | 'domain' | 'health' | 'audit';
  action: string;
  title: string;
  summary: string;
  status: 'success' | 'warning' | 'error' | 'info';
  actorName: string | null;
  actorEmail: string | null;
  sourceType: string;
  metadata: Record<string, unknown>;
}

export interface SiteAppSummary {
  id: string;
  name: string;
  slug: string;
  description: string;
  mainModule: string;
  compatibilityDate: string;
  observabilityEnabled: boolean;
  createdAt: string;
  updatedAt: string;
  git: {
    connected: boolean;
    repoFullName: string | null;
    branchPattern: string | null;
    environmentName: string | null;
    enabled: boolean;
    lastTriggeredAt: string | null;
    lastSyncStatus: string | null;
    lastSyncError: string | null;
  };
  cloudflare: {
    accounts: Array<{
      accountId: string;
      accountName: string;
      alias: string | null;
      cfAccountId: string;
      accountStatus: string;
      scriptName: string;
      workersDevUrl: string | null;
      workersDevEnabled: boolean;
      activeVersionId: string | null;
      deployedAt: string | null;
      externalChangeDetected: boolean;
    }>;
    primaryAccountId: string | null;
    primaryAccountName: string | null;
    primaryScriptName: string;
  };
  deployment: {
    status: string;
    environmentName: string | null;
    cfVersionId: string | null;
    cfDeploymentId: string | null;
    revisionNumber: number | null;
    commitMessage: string | null;
    lastDeployedAt: string | null;
    durationMs: number | null;
    errorMessage: string | null;
    errorGuidance: PlainLanguageTranslation | null;
    workersDevUrl: string | null;
  };
  routing: {
    status: 'active_custom_domain' | 'workers_dev_only' | 'pending_dns' | 'error' | 'not_configured';
    primaryUrl: string | null;
    candidateUrls: SiteAppCandidateUrl[];
    domainMappingsCount: number;
    proxyMappingsCount: number;
    customDomains: Array<{
      id: string;
      hostname: string;
      routePattern: string;
      status: string;
      zoneId: string;
      accountId: string;
      lastVerifiedAt: string | null;
    }>;
  };
  bindings: {
    totalCount: number;
    unlinkedCount: number;
    unapprovedCount: number;
    missingDeclaredCount: number;
    readinessStatus: ReadinessStatus;
    summary: string;
    latestProvisioningStatus: string | null;
    latestProvisioningAt: string | null;
  };
  build: {
    readiness: BuildManifestInspection['readiness'];
    hasPackageJson: boolean;
    requiresExternalBuild: boolean;
    configuredBuildCommand: string | null;
    runnerConfigured: boolean;
    latestBuildStatus: string | null;
    latestBuildAt: string | null;
    summary: string;
  };
  health: {
    status: WebsiteHealthStatus;
    monitoringState?: MonitoringState;
    statusLabel: string;
    targetUrl: string | null;
    httpStatus: number | null;
    responseTimeMs: number | null;
    sslStatus: string | null;
    tlsExpiresAt?: string | null;
    degradedReason?: string | null;
    dnsStatus: string | null;
    routeStatus: string | null;
    lastCheckedAt: string | null;
    lastSuccessfulAt: string | null;
    recentFailureCount: number;
    errorMessage: string | null;
    monitoringEnabled?: boolean;
    monitoringIntervalSeconds?: number | null;
    consecutiveFailures?: number;
  };
  activeIncident?: {
    id: string;
    title: string;
    severity: IncidentSeverity;
    status: IncidentStatus;
    failureCount: number;
    lastSeenAt: string;
  } | null;
  readinessSummary: {
    overallStatus: ReadinessStatus;
    readyCount: number;
    attentionCount: number;
    blockedCount: number;
    notConfiguredCount: number;
    unavailableCount: number;
    totalPillars: number;
  };
  onboarding: {
    hasRecord: boolean;
    status: OnboardingWorkflowStatus;
    currentStep: number;
    completedCount: number;
    totalSteps: number;
  };
}

export interface UnlinkedWorkerSummary {
  inventoryId: string;
  accountId: string;
  accountName: string;
  accountStatus: string;
  scriptName: string;
  workersDevUrl: string | null;
  workersDevEnabled: boolean;
  compatibilityDate: string | null;
  lastSyncedAt: string;
}

export interface SitesAppsListResponse {
  apps: SiteAppSummary[];
  onboardingDrafts: SiteAppOnboardingRecord[];
  unlinkedWorkers: UnlinkedWorkerSummary[];
  summary: {
    totalApps: number;
    deployedApps: number;
    attentionApps: number;
    notCheckedApps: number;
    healthyApps: number;
    pausedOnboardingCount: number;
  };
}

export interface SiteAppOverviewResponse {
  app: SiteAppSummary;
  readiness: SiteAppReadinessReport;
  healthSummary: SiteAppHealthSummary;
  onboarding: SiteAppOnboardingSnapshot;
  activity: SiteAppActivityEvent[];
  auditIncluded: boolean;
  manifest: BuildManifestInspection;
  runnerConfig: BuildRunnerPublicConfig;
  recentBuildRuns: BuildRunRecord[];
}





