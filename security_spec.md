# Security Specification — Nightline 05: Last Car (`leads`)

## 1. Data Invariants
1. **Write-Only Public Dropbox (PII Isolation)**: Unauthenticated browser players can only `create` a document in `/leads/{leadId}`. They can never `get`, `list`, `update`, or `delete` any document in `/leads`.
2. **Strict Schema Enforcement**: Every `/leads/{leadId}` document must contain **only** `['email', 'consent', 'timestamp']` — no extra/ghost fields are allowed.
3. **Explicit Opt-In Consent**: `consent` must be boolean `true`.
4. **Email Format & Size Bounds**: `email` must be a string with length `5..254` matching `^[^\s@]+@[^\s@]+\.[^\s@]{2,}$`.
5. **Temporal Integrity**: `timestamp` must strictly equal `request.time` (`serverTimestamp()`). Client-forged timestamps are rejected.
6. **Path Hardening**: `{leadId}` must match `^[a-zA-Z0-9_\-]+$` with length `<= 128`.
7. **Admin-Only PII Read Access**: Only an authenticated, email-verified admin (`request.auth.token.email_verified == true` and either the bootstrapped owner email `imamartin81@gmail.com` or an entry in `/admins/{uid}`) may `get`, `list`, or `delete` leads.
8. **Immutability**: Leads cannot be updated after creation (`allow update: if false`).

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Shadow/Ghost Field Injection**: `{ email: "a@b.co", consent: true, timestamp: SERVER_TIME, isAdmin: true }` -> `PERMISSION_DENIED`
2. **Consent Bypass (`false`)**: `{ email: "a@b.co", consent: false, timestamp: SERVER_TIME }` -> `PERMISSION_DENIED`
3. **Consent Type Poisoning (string)**: `{ email: "a@b.co", consent: "true", timestamp: SERVER_TIME }` -> `PERMISSION_DENIED`
4. **Client-Forged Timestamp**: `{ email: "a@b.co", consent: true, timestamp: "2020-01-01T00:00:00Z" }` -> `PERMISSION_DENIED`
5. **Invalid Email Syntax**: `{ email: "not-an-email", consent: true, timestamp: SERVER_TIME }` -> `PERMISSION_DENIED`
6. **Email Size Exhaustion (>254 chars)**: `{ email: "a".repeat(250) + "@b.com", consent: true, timestamp: SERVER_TIME }` -> `PERMISSION_DENIED`
7. **Missing Required Field (`timestamp`)**: `{ email: "a@b.co", consent: true }` -> `PERMISSION_DENIED`
8. **ID Poisoning (invalid characters / >128 chars)**: Create at `/leads/bad$id` or `/leads/<200-char-id>` -> `PERMISSION_DENIED`
9. **Public PII `get` Scrape**: Unauthenticated or non-admin authenticated `get(/leads/lead1)` -> `PERMISSION_DENIED`
10. **Public PII `list` Scrape**: Unauthenticated or non-admin authenticated `list(/leads)` -> `PERMISSION_DENIED`
11. **Unverified Admin Email Spoof**: Signed-in user with `email: "imamartin81@gmail.com"` and `email_verified: false` reading `/leads` -> `PERMISSION_DENIED`
12. **Lead Tampering / Update**: Any `update` on `/leads/lead1` (even changing `consent` or `email`) -> `PERMISSION_DENIED`
