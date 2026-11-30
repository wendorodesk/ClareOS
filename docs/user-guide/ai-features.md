# AI Code, SQL & Error Diagnosis

ClareOS includes optional Gemini-powered engineering helpers for Worker coding, D1 SQL drafting, and deployment/proxy failure triage (`src/worker/routes/ai.ts`).

---

## 1. Prerequisites, Org Toggle & Quotas

- **Server Secret**: `GEMINI_API_KEY` must be configured on the backend server (`.env` for Node.js, or `wrangler secret put GEMINI_API_KEY` for Cloudflare Workers). The key stays strictly server-side and is never sent to browsers.
- **Organization Toggle**: Org admins (`org_admin` / `super_admin`) can disable or enable AI across the entire organization via **Settings → Organization Preferences** (`PATCH /api/organization` `{ aiEnabled: boolean }`). When disabled, all `/api/ai/*` generation endpoints return `HTTP 403`.
- **Model**: Uses `gemini-4-hydrogen` via the official `@google/genai` SDK.
- **Permissions**: Requires `ai.use` (enabled by default on `operator`, `developer`, `org_admin`, and `super_admin`; disabled on `viewer`) plus email verification clearance (`requireVerifiedEmail('sensitive')`).
- **Rate Limits & Daily Org Quotas**:
  - Per-user burst rate limit: **`30` requests per `60` seconds**.
  - Daily organization quota (`ai_usage_daily`): Defaults to `250` requests/day (`AI_DAILY_ORG_REQUEST_LIMIT`) and `500,000` input characters/day (`AI_DAILY_ORG_CHAR_LIMIT`); exceeding either returns `HTTP 429`. Inspect usage via `GET /api/ai/quota`.
- **Secret Redaction**: `redactAiPayload()` strips API keys, Bearer tokens, PEM blocks, and database URLs before forwarding prompts/logs to Gemini.
- **Status Check**: `GET /api/ai/status` and `GET /api/ai/quota` report `{ configured, orgAiEnabled, model, dailyUsage, dailyLimits }`. When `GEMINI_API_KEY` is unset, AI endpoints return HTTP `503`.

---

## 2. Where AI Features Appear in the UI

### A. AI Code Assist (`Projects → Editor`)
Calls `POST /api/ai/code-assist`:
- **Modes**:
  - `generate`: Generates a new Cloudflare Worker ES module (`export default { async fetch(request, env, ctx) { ... } }`).
  - `refactor`: Refactors the active file shown in CodeMirror (`currentCode`, max `40,000` chars).
  - `explain`: Explains the active file without modifying code.
- **Input limit**: `instruction` between `3` and `4,000` characters.
- **Audit**: Every `code-assist` call creates an `ai.code_assist` audit log entry.

### B. AI Failure Diagnosis (`Deployments & Canary → Failed Job`)
Calls `POST /api/ai/diagnose`:
- Sends the job's error message (max `8,000` chars), logs (max `16,000` chars), and sanitized metadata (`contextType`: `deployment`, `proxy`, `worker`, or `general`).
- Returns structured JSON containing `summary`, `rootCause`, and step-by-step `remediationSteps`.

### C. AI SQL Assist (`Resources → D1 SQL Console`)
Calls `POST /api/ai/sql-assist`:
- Sends your natural-language prompt (`3–2,000` chars), D1 database name, and up to `50` table DDL definitions (`sqlite_master`).
- Returns a draft SQLite/D1 SQL statement, brief explanation, and `isWriteOperation` flag so you can review the SQL before clicking Run.

---

## 3. Privacy & Data Handling Note

When an authorized user explicitly triggers an AI assist or diagnosis button, the active code snippet, D1 schema DDL, or deployment error text is sent from the ClareOS backend to the Gemini API using your configured `GEMINI_API_KEY`. Avoid pasting live secrets directly into Worker code or AI prompts — store secrets in `secret_text` project bindings instead.

---

## Related Documentation

- [Projects & Multi-Module Editor](./projects.md)
- [Resources (D1, R2, KV, Queues, Domains)](./resources.md)
- [Secrets & Credential Management](../configuration/secrets.md)
