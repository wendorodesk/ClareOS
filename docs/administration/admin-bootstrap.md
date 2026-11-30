# Admin Bootstrap & Email Verification Policy

This guide explains how initial administrator accounts are created in ClareOS, what actions require a verified email address, and how the built-in emergency admin recovery policy operates when outbound email delivery is unconfigured.

---

## How First Admin Accounts Are Created (Bootstrap)

ClareOS does **not** use a separate CLI script, environment seed variable, or bootstrap secret to create administrators.

Instead, every self-service registration through `POST /api/auth/register` (accessible on the **Create Account** tab of the sign-in screen):
1. Creates a new user in `users` with `email_verified = 0`.
2. Creates a new organization in `organizations`.
3. Assigns that user as `super_admin` (`organization_members.role = 'super_admin'`) inside their organization.

> **Multi-Tenant Registration Note**: Because registration creates a fresh organization owned by the registrant, registering a second user via `POST /api/auth/register` creates a second **separate workspace**, not an admin inside your first organization. To add administrators to an existing workspace, an existing `org_admin` or `super_admin` must invite or provision them inside **Team & Permissions** (see [Users, Roles & Permissions](./users-and-roles.md)).

---

## Email Verification Policy (`evaluateEmailVerificationPolicy`)

ClareOS checks `auth.emailVerified` via `requireVerifiedEmail(mode)` (`src/worker/security.ts`). Depending on the route sensitivity, one of three enforcement modes applies:

### 1. `'sensitive'` Mode (Core Infrastructure & User Security)
Used on mutating routes across `/api/accounts`, `/api/projects`, `/api/deployments`, `/api/canary`, `/api/proxy`, `/api/resources`, `/api/git`, `/api/observability`, `/api/workers`, `/api/organization`, MFA setup/disable, and passkey management.

| Runtime State | Email Provider Configured? (`RESEND_API_KEY` or `EMAIL_WEBHOOK_URL`) | `REQUIRE_EMAIL_VERIFICATION` | User Email Verified? | Outcome |
| :--- | :--- | :--- | :--- | :--- |
| Any | Any | Any | **Yes** | **Allowed** |
| Development / Test | No | Unset / `false` | No | **Allowed** (`X-Email-Verification-Status: unverified-dev-unconfigured`) |
| Development / Test | Yes **or** `true` | — | No | **Blocked (`403 EMAIL_VERIFICATION_REQUIRED`)** |
| Production | Yes **or** `true` | — | No | **Blocked (`403 EMAIL_VERIFICATION_REQUIRED`)** |
| Production | No | Unset / `false` | No (`super_admin` or `org_admin`) | **Allowed** emergency recovery (`X-Email-Verification-Status: unverified-provider-unconfigured`) |
| Production | No | Unset / `false` | No (`developer`, `operator`, `viewer`) | **Blocked (`403 EMAIL_VERIFICATION_UNAVAILABLE`)** |

### 2. `'delegation'` Mode (Team & Workspace Expansion)
Used on `POST /api/organizations`, `POST /api/team/members`, `PATCH /api/team/members/:id`, `DELETE /api/team/members/:id`, `POST /api/team/invitations`, and `DELETE /api/team/invitations/:id`.

- **Development (email unconfigured & flag off)**: Allowed (`unconfigured_dev`).
- **Email configured OR `REQUIRE_EMAIL_VERIFICATION="true"`**: Blocked (`403 EMAIL_VERIFICATION_REQUIRED`) until verified.
- **Production with email unconfigured**: **Always blocked** for everyone — including `super_admin` (`403 EMAIL_VERIFICATION_UNAVAILABLE`). You must configure transactional email before inviting teammates or creating additional organizations in production.

### 3. `'always'` Mode (Invitation Acceptance)
Used on `POST /api/team/invitations/accept`.

- **Always requires `email_verified = 1`**, regardless of `ENVIRONMENT`, email configuration, or admin role.

---

## Avoiding Accidental Admin Lockout

Keep these rules in mind when hardening production settings:

1. **Never set `REQUIRE_EMAIL_VERIFICATION="true"` without an email provider or pre-verified SSO account**:
   Setting `REQUIRE_EMAIL_VERIFICATION="true"` while `RESEND_API_KEY` and `EMAIL_WEBHOOK_URL` are both empty disables the `unconfigured_admin_recovery` fallback. Unverified `super_admin` users will be locked out of all sensitive operations (`403 EMAIL_VERIFICATION_REQUIRED`) with no way to receive verification emails.
2. **Verify Admin Email Immediately After Configuring Email**:
   If you bootstrapped your `super_admin` before setting up `RESEND_API_KEY` or `EMAIL_WEBHOOK_URL`, open **Security & Identity** and click the verification resend action (sending `POST /api/auth/resend-verification`) right after deploying your email secrets.
3. **Note on Social SSO Bootstrap**:
   Signing in for the first time with **Google, GitHub, or Microsoft SSO** creates your initial user with `email_verified = 1` immediately because the provider verified your address during OAuth.

---

## Related Guides

- [Password Recovery](./password-recovery.md)
- [Environment Variables](../configuration/environment-variables.md)
- [Authentication Issues Troubleshooting](../troubleshooting/authentication.md)
