# Settings roadmap: sessions, two-step sign-in, and digests

Status: design specification only. No controls ship until the APIs below exist.
This keeps Settings from offering visual-only switches that cannot keep their promises.

## 1. Active sessions and "Sign out other sessions"

**Backend already has:** a `UserSession` table and session revocation helpers used by
password change and logout. There is no user-facing listing or revoke endpoint yet.

**Settings surface:** under **Sign-in & security**, below the password form, add a flat
"Active sessions" list. Each row shows device/browser label (derived server-side from
request headers, not stored fingerprints), approximate location if known, first seen,
last seen, and a "This device" badge on the current session.

**Actions**

- "Sign out other sessions" (primary action for this section after a confirmation step).
  Keeps the current session valid.
- Per-row "Sign out" for a specific other session.
- If the current session is revoked elsewhere, the next API call returns 401 and the app
  returns to login with a plain "You were signed out on another device" notice.

**API contract (proposed)**

- `GET /api/account/sessions` → `[{ id, label, created_at, last_seen_at, is_current }]`
- `DELETE /api/account/sessions/{id}` → 204; `409` if targeting current session.
- `DELETE /api/account/sessions/others` → `{ revoked: number }`.

**States:** loading skeleton; empty (only current session); error with Retry; success
status announced via `role="status"`; no claim of geolocation if unavailable.

**Privacy:** never return raw session tokens or IP addresses; label is best-effort
posture, not a security guarantee. No on-chain data is involved.

## 2. Two-step sign-in (email code)

**Why email code first:** the product already sends time-limited verification and
password-reset emails and stores one-time tokens; this fits the current account model
without introducing a new identity provider.

**Settings surface:** in **Sign-in & security**, a "Two-step sign-in" row with status
"Off" or "Email code on file", a primary "Enable email code" action, and a "Change
email" link that points to the existing email form. Do not offer SMS or authenticator
apps in the first release.

**Flow**

1. Enable: verify the current password, send a short-lived code to the current email,
   confirm the code, and persist `two_step_enabled` with an audit timestamp.
2. Sign-in: after password success, create a short-lived challenge and show a code-entry
   step. Sessions are created only after the code verifies. Rate-limit attempts and
   re-use the existing login guard.
3. Disable: require current password and a fresh code; show other sessions are signed
   out (consistent with password change).

**API contract (proposed)**

- `POST /api/account/two-step/enable` → sends code.
- `POST /api/account/two-step/confirm` → `{ code }` → enables.
- `POST /api/account/two-step/disable` → `{ current_password, code }`.
- `POST /api/auth/login` returns a pending challenge instead of a session cookie when
  two-step is enabled; `POST /api/auth/two-step/verify` completes sign-in.

**Constraints:** no “remember this browser” bypass in v1; recovery is email-based and
must be documented. Never claim this is phishing-resistant or app-based 2FA.

## 3. Snapshot and critical-hotspot digests

**Backend already has:** real snapshot periods, severity classes, and an email sender.
There is no subscription, scheduler, or unsubscribe token model yet.

**Settings surface:** under **Workspace**, a "Monitoring digests" card with a single
email delivery address (the verified account email), city scope (defaults to the active
city, never another LGU's data), and frequency: Off / New snapshot / Weekly summary.
Critical hotspot threshold is a simple severity choice (Critical only, Critical + High)
— not a custom numeric temperature threshold, because severity is relative to the LGU
snapshot and must not look like an absolute standard.

**Copy requirement:** every digest and the Settings row states the actual lag:
"8-day MODIS snapshot. Daily thermal passes typically arrive 3–4 days late; the 8-day
composite about two weeks. This is not a real-time alert."

**API contract (proposed)**

- `GET/PUT /api/account/digest-preferences` → city slug, frequency, minimum severity,
  enabled flag.
- `POST /api/account/digest-preferences/unsubscribe?token=…` — signed, time-limited
  unsubscribe link included in every email.
- Scheduler job runs after snapshot ingestion, deduplicates per user/city/snapshot, and
  logs delivery outcomes without storing email bodies.

**States:** Off (default), enabled with next-digest explanation, verification needed,
failure to save with inline Retry, and unsubscribe landing page that confirms success
without requiring login.

## Explicitly not in this roadmap

- Mainnet network selection (Stellar Testnet only).
- Optional hiding of method, data-source, or caveat sections in reports.
- Cooling-model or real-time alert claims.
- Role self-service changes without an administrator/tenant model.
