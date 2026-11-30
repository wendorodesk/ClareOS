# Tutorial: Connect a Cloudflare Account

This step-by-step tutorial walks through connecting one or more Cloudflare accounts (Domain B infrastructure credentials) to ClareOS so you can sync Workers, deploy code, provision D1/R2/KV resources, and manage routes.

> **Offline Verification Note**: Live calls to Cloudflare's REST API (`api.cloudflare.com`) and Cloudflare OAuth endpoints (`dash.cloudflare.com/oauth2/*`) cannot be executed in this offline workspace and remain **UNVERIFIED** against live Cloudflare servers here. The flows below document the exact endpoints and token validation implemented in `src/worker/routes/accounts.ts` and `src/worker/cloudflare-api.ts`.

---

## Prerequisites

- You are signed in to ClareOS with the `accounts.write` permission (`developer`, `org_admin`, or `super_admin`).
- In production or when email delivery is enabled, your ClareOS email address is verified (`sensitive` policy mode; see [Admin Bootstrap & Recovery](../administration/admin-bootstrap.md)).
- Your Cloudflare Account ID (32-character hex string visible in the Cloudflare Dashboard URL or Workers Overview sidebar).

---

## Method 1: Connect with a Scoped Cloudflare API Token (Recommended)

### Step 1: Create a Scoped Token in Cloudflare
1. Sign in to the [Cloudflare Dashboard](https://dash.cloudflare.com/) -> **My Profile** -> **API Tokens** -> **Create Token** -> **Create Custom Token**.
2. Grant only the Account/Zone scopes your team needs:
   - **Required for Workers & Sync**: `Account · Workers Scripts · Edit`, `Account · Account Settings · Read`.
   - **Optional for Resources**: `Account · D1 · Edit`, `Account · Workers R2 Storage · Edit`, `Account · Workers KV Storage · Edit`, `Account · Queues · Edit`.
   - **Optional for Worker Proxy Primary Account**: `Zone · DNS · Edit`, `Zone · Workers Routes · Edit`, `Zone · Zone · Read`.
   - **Optional for Analytics & Live Tail**: `Account · Account Analytics · Read`, `Account · Workers Tail · Read`.
3. Under **Account Resources**, scope the token specifically to the target Cloudflare account (avoid Global API Keys).
4. Copy the token (`cfat_...`).

### Step 2: Add the Account in ClareOS
1. Open **Cloudflare Accounts** (`AccountsView`) in the sidebar.
2. Click **Connect Account** and ensure the **API Token** tab is active.
3. Fill in the form:
   - **Account Name**: Friendly label (e.g., `Production Edge - Account A`).
   - **Cloudflare Account ID**: Your 32-character hex Cloudflare Account ID.
   - **API Token**: Paste your scoped token (`POST /api/accounts/token`).
   - **Alias / Group / Labels** *(optional)*: Organize large fleets (`prod`, `eu-primary`, `client-a`).
   - **Set as Default Account** *(optional)*: Pre-selects this account in views like Resources.
4. Click **Verify & Connect Account**.

### Step 3: What Happens Behind the Scenes
1. ClareOS verifies the token directly against Cloudflare (`GET /accounts/:id` and `/user/tokens/verify`) to detect expiration and status.
2. ClareOS encrypts the token with **AES-256-GCM** using `ENCRYPTION_KEY` before saving `encrypted_api_token` and `api_token_iv` to D1. The plaintext token is never stored or returned to browsers.
3. ClareOS optionally triggers an initial Worker inventory sync so your existing scripts appear right away.

---

## Method 2: Connect via Cloudflare OAuth 2.0 (Domain B)

If your instance configures `CLOUDFLARE_OAUTH_CLIENT_ID` and `CLOUDFLARE_OAUTH_CLIENT_SECRET`:
1. Click **Connect Account** -> **Cloudflare OAuth** tab.
2. Note the displayed **Redirect URI** (`<APP_URL>/api/accounts/oauth/callback`) and ensure it matches your Cloudflare OAuth app registration.
3. Click **Authorize with Cloudflare** (`POST /api/accounts/oauth/start`).
4. Approve the PKCE OAuth prompt in the popup; Cloudflare redirects back with encrypted `oauth_access_token` and `oauth_refresh_token` stored in D1.

---

## Method 3: Bulk Import Accounts (CSV / JSON)

For fleets of 10–100+ accounts:
1. Click **Bulk Import** (`POST /api/accounts/bulk-import`).
2. Paste JSON (`[{ "accountName": "...", "cfAccountId": "...", "apiToken": "..." }]`) or CSV lines (`accountName,cfAccountId,apiToken,alias,accountGroup`).
3. Toggle **Sync Worker Inventory on Import** and submit. ClareOS validates and encrypts each account individually and returns a per-account summary.

---

## Verifying Connectivity & Rotating Tokens

- Click **Verify** on any account row to re-check token health (`Healthy`, `Expires <24h`, `Token Expired`, or `Verify Needed`).
- Click **Rotate Token** before expiration to validate and swap in a replacement API token without losing deployment history or proxy mappings.

---

## Next Steps

- [Create Your First Worker Project](./create-first-worker.md)
- [Configure the Worker Proxy](./configure-proxy.md)
- [Cloudflare API Errors Troubleshooting](../troubleshooting/cloudflare-errors.md)
