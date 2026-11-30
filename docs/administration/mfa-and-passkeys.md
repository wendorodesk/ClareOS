# MFA (TOTP) & WebAuthn Passkeys

ClareOS includes two built-in second-factor / passwordless mechanisms under **Security & Identity** (`IdentitySecurityView`): Time-based One-Time Passwords (**TOTP MFA**) with recovery codes, and hardware/platform **WebAuthn Passkeys**.

---

## TOTP Two-Factor Authentication

ClareOS implements **RFC 6238** HMAC-SHA1 6-digit codes with a 30-second step (`windowSteps = 1`, accepting ±1 step for clock skew).

### Setup & Activation
1. Navigate to **Security & Identity** -> **Multi-Factor Authentication (TOTP)**.
2. Click **Initialize TOTP Setup** (`POST /api/auth/mfa/setup`).
   - Requires verified email (`sensitive` policy mode).
   - Stores your Base32 secret encrypted with AES-256-GCM temporarily in `APP_KV` under `mfa_pending:<userId>` for **10 minutes** (`600s` TTL).
3. Scan or paste the `otpauth://totp/ClareOS:...` URI or Base32 secret into 1Password, Google Authenticator, Authy, or Bitwarden.
4. Enter the 6-digit code and click **Enable MFA** (`POST /api/auth/mfa/enable`).
   - ClareOS encrypts the secret permanently into `users.mfa_secret_encrypted` / `mfa_secret_iv`, upgrades your current session to `mfa_verified = 1`, and generates **8 single-use recovery codes** formatted as `XXXXX-XXXXX`.

> **Critical**: Recovery codes are hashed with SHA-256 into `totp_recovery_codes` and displayed **only once**. Store them in a secure password manager or offline vault immediately.

### Sign-In Behavior & Anti-Replay When MFA Is Enabled
When `mfa_enabled = 1`, password login and Social SSO issue a restricted session (`mfa_verified = 0`). All endpoints except `mfa/verify`, `auth/me`, and `logout` return HTTP `403` (`{ mfaRequired: true }`) until you submit either a valid 6-digit TOTP code or one unused `XXXXX-XXXXX` recovery code to `POST /api/auth/mfa/verify`. On verification, ClareOS revokes the pre-MFA session and issues a new upgraded session.

To prevent same-window replay attacks across concurrent or sequential requests, ClareOS atomically records the verified 30-second step counter in `users.totp_last_used_step` across enable, verify, recovery-code regeneration, and disable flows—rejecting any repeated code from the same or an earlier step (`HTTP 401`).

### Regenerating Recovery Codes or Disabling MFA
- **Regenerate Recovery Codes**: Requires a current 6-digit TOTP code (`POST /api/auth/mfa/recovery-codes/regenerate`), which replaces all prior recovery codes.
- **Disable MFA**: Requires **both** your account password and a live 6-digit TOTP code (`POST /api/auth/mfa/disable`).

---

## WebAuthn Passkeys

ClareOS verifies WebAuthn ceremonies purely via Web Crypto (`src/worker/crypto.ts`) without external RP dependencies:

- **Supported Algorithms**: `ES256` (COSE `-7`, P-256 ECDSA) and `RS256` (COSE `-257`, RSASSA-PKCS1-v1_5 SHA-256).
- **Supported Attestation Formats**: `none` and `packed` (self-attested only).
- **Relying Party ID (`rpId`)**: Derived dynamically from `new URL(APP_URL || request.url).hostname`. For example, `http://localhost:3000` uses `rpId = "localhost"`, while `https://clareos.example.com` uses `rpId = "clareos.example.com"`.
- **Challenge Expiration**: Challenges in `webauthn_challenges` expire after **5 minutes** and are single-use (`consumed_at`).

### User Verification, Anti-Enumeration & MFA Bypass Rules
- During passkey registration (`POST /api/auth/passkeys/register-options`), ClareOS persists the requested `userVerification` policy in `webauthn_challenges.user_verification` and enforces `userVerification = "required"` whenever explicitly requested or when TOTP MFA is enabled on the account. `register-verify` rejects attestations missing the `UV` bit when `required`.
- During passkey sign-in options (`POST /api/auth/passkeys/login-options`), ClareOS always returns `allowCredentials: []` (discoverable/resident credentials) regardless of whether the submitted email exists, preventing account and credential enumeration.
- During passkey sign-in (`POST /api/auth/passkeys/login-verify`):
  - **Sign-Counter Monotonicity**: If a credential already has `sign_count > 0`, any assertion returning a non-incrementing counter is rejected (`Passkey sign counter regression detected`) as a possible cloned credential.
  - **MFA Bypass**: If the authenticator asserts the User Verified (`UV`) bit (`authInfo.userVerified === true`), passkey login satisfies MFA (`bypassMfa: true`). If `UV` is false and MFA is enabled, the user is still prompted for TOTP verification (or rejected if `userVerification = "required"`).

---

## Active Sessions & Device Hygiene

From **Security & Identity** you can:
- **Rotate Current Session (`POST /api/auth/sessions/rotate`)**: Revokes your current token and replaces it with a fresh token + CSRF token without signing you out.
- **Revoke Individual Sessions (`DELETE /api/auth/sessions/:id`)**: Sign out a lost laptop or stale browser remotely.
- **Revoke All Other Sessions (`DELETE /api/auth/sessions`)**: Keeps your current browser active and terminates every other active session immediately.

---

## Related Guides

- [Authentication & SSO](./authentication.md)
- [Password Recovery](./password-recovery.md)
- [Authentication Issues Troubleshooting](../troubleshooting/authentication.md)
