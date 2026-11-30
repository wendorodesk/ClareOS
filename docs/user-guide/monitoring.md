# Monitoring & Alerting

The **Governance & Security → Monitoring & Alerts** view combines platform deployment telemetry, Cloudflare GraphQL Edge Analytics, ephemeral Workers Live Tail sessions, and outbound Alerting Webhooks.

---

## 1. KPI Summary Strip

At the top of **Monitoring & Logs**, ClareOS computes organization-wide totals:
- **Deployment Success Rate**: Percentage of recorded deployments with status `Success`.
- **Queue Retry Attempts**: Total deployment attempts currently/historically recorded in `Retrying`.
- **Sync Errors**: Connected Cloudflare accounts currently in error or expired state.
- **Average Duration**: Mean upload/deployment latency (`avgDurationMs`) across completed jobs.

---

## 2. Edge Analytics & Live Tail Tab

Query live Worker runtime metrics (`GET /api/observability/analytics`) and provision WebSocket tailing (`src/worker/routes/observability.ts`):

- **Account & Script Filter**: Select a connected Cloudflare account, optionally enter a `scriptName`, and choose a lookback window (`6h`, `24h`, `72h`, or `7 days`; API clamps `hours` to `1–168`).
- **Metrics Shown**: Edge Requests, Edge Error Rate %, CPU P99 (microseconds), plus correlated ClareOS Proxy Gateway requests and average proxy latency from `worker_proxy_logs`.
- **Hourly Breakdown Table**: Displays up to 24 hourly buckets with Script, Requests, Errors, and CPU P50/P99.
- **Cloudflare Workers Live Tail Sessions**:
  - Requires `monitoring.write` and a script name (`^[a-z0-9-]+$`).
  - Provisions an ephemeral Cloudflare tail session (`POST /api/observability/tails`) returning a `wss://` WebSocket tail URL with expiration timestamp.
  - Copy the WebSocket URL to connect with a WebSocket client or close active sessions cleanly (`DELETE /api/observability/tails/:id`).

> **Verification Note:** GraphQL analytics and Live Tail URL creation require a live connected Cloudflare token with `Account Analytics: Read` and `Workers Tail: Edit` (`UNVERIFIED` against live Cloudflare in offline tests).

---

## 3. Alerting Webhooks Tab

Configure outbound alert notifications (`alert_webhooks` and `alert_deliveries` tables):

- **Who Can Manage Webhooks**: Viewing webhooks/deliveries requires `monitoring.read`; creating, toggling, testing, or deleting webhooks requires **`security.manage`** (default on `org_admin` and `super_admin`) plus email verification clearance.
- **Supported Providers**: `Slack Incoming Webhook`, `Discord Webhook`, or `Custom JSON Webhook`.
- **Optional HMAC Signing Secret**: If a secret (`8–256` chars) is supplied, it is encrypted at rest via `ENCRYPTION_KEY` and used to sign webhook deliveries.
- **Subscribable Alert Events (`ALL_ALERT_EVENTS`)**:
  - `deployment.failed`
  - `worker.drift_detected`
  - `proxy.unhealthy`
  - `canary.auto_rollback`
  - `git.deploy_triggered`
  - `account.token_expiring`
- **Testing & Pause/Enable**: Use **Test** (`POST /api/observability/alerts/:id/test`) to send a synthetic test payload and inspect the recorded HTTP status code and response in **Recent Alert Deliveries**.

---

## Related Documentation

- [Tutorial: Set Up Monitoring & Webhooks](../tutorials/setup-monitoring.md)
- [Logs, Audit Trail & History](./logs.md)
