# Projects & Multi-Module Editor

A **Project** in ClareOS is a multi-module Cloudflare Worker workspace stored in D1 (`worker_projects`, `project_files`) and R2 (`SOURCE_BUCKET`), complete with environment-specific bindings, secrets, and immutable revisions.

---

## 1. Supported Project Files & Upload Limits

The **Projects** view includes an embedded **CodeMirror 6** editor with syntax highlighting for JavaScript, TypeScript, JSON, HTML, CSS, and SQL.

### Security & Validation Limits (`src/worker/security.ts`)
- **Permitted file extensions**: `.js`, `.mjs`, `.cjs`, `.ts`, `.mts`, `.jsx`, `.tsx`, `.json`, `.txt`, `.html`, `.css`, `.sql`, `.wasm`, `.toml`.
- **Path sanitization (`sanitizeModulePath`)**: Rejects null bytes, backslashes, leading `/`, Windows drive letters (`C:`), `.` or `..` traversal segments (Zip Slip protection), and characters outside `[a-zA-Z0-9._-]`.
- **Single-file payload limit**: `2 MB` via editor JSON upsert (`upsertFileSchema`).
- **ZIP archive upload limit**: `10 MB` (`MAX_UPLOAD_BYTES`) total compressed/extracted size and max `300` file entries (`MAX_ZIP_ENTRIES`), validated against ZIP magic headers (`PK\x03\x04` etc.) and valid UTF-8 for text modules / WebAssembly magic header for `.wasm`.

---

## 2. Project Configuration Settings

Each project defines:
- **Name & Description**: Human-readable label (`2–100` chars) and auto-generated default `slug`.
- **Main Module**: Entrypoint module path (defaults to `src/index.ts`).
- **Compatibility Date**: Cloudflare Workers `YYYY-MM-DD` date (defaults to `2026-01-01`).
- **Compatibility Flags**: Array of Cloudflare runtime flags (e.g., `nodejs_compat`).
- **Observability Enabled**: Controls whether `observability: { enabled: true/false }` metadata is attached on upload.

---

## 3. Bindings & Write-Only Secrets

Under a Project's **Bindings & Secrets** panel, you configure runtime bindings per `environmentName` (default `production`) and optionally scoped to a specific `cloudflareAccountId` (or shared across all targets when `cloudflareAccountId` is unset):

| Binding Type | Purpose | Client Read Behavior |
| --- | --- | --- |
| `plain_text` | Non-sensitive environment variable (`vars`) | Plain value returned to authorized project readers |
| `secret_text` | Encrypted Worker secret (`ENCRYPTION_KEY` AES-256-GCM) | **Write-only** — `GET /api/projects/:id` returns `plain_value: null` and `isSecretConfigured: true` |
| `kv_namespace` | Cloudflare KV Namespace binding (`id`) | Shows binding name and resource ID |
| `r2_bucket` | Cloudflare R2 Bucket binding (`bucket_name`) | Shows binding name and bucket name |
| `d1` | Cloudflare D1 Database binding (`id`) | Shows binding name and database UUID |
| `durable_object_namespace` | Durable Object binding (`class_name`, optional `script_name`) | Shows metadata JSON |
| `service` | Worker-to-Worker Service Binding | Shows target service metadata |
| `queue` | Cloudflare Queue producer binding | Shows target queue metadata |

- Editing `secret_text` bindings requires the `projects.secrets` permission.
- Creating or editing `d1`, `r2_bucket`, or `kv_namespace` bindings requires **explicit remote approval** (`approved: true` in API / checkbox confirmation) so operators consciously authorize remote Cloudflare infrastructure references.

---

## 4. Revisions & Source Validation

- Click **Validate** to verify the project has a valid main module present and passes structural checks before deploying.
- Saving commits or deploying creates an immutable snapshot in `project_revisions` + R2 (`orgs/<orgId>/projects/<projectId>/revisions/<rev>/`) that can be restored later in **Versions & Rollbacks**.

---

## Related Documentation

- [Tutorial: Create Your First Worker](../tutorials/create-first-worker.md)
- [Tutorial: Manage Worker Secrets](../tutorials/manage-secrets.md)
- [Deployments & Canary Rollouts](./deployments.md)
