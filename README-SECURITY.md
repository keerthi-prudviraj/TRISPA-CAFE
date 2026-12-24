# TRISPA CAFÉ – security hardening, stage 1 (review/staging only)

This is an overlay against the uploaded December 24 project source, not a new project.
It includes changed backend, React, rules, dependency lock, and tests. Existing original
logo files, Firebase web config, Docker, Terraform and Jenkins files are not replaced.

## Local installation
Use the security/hardening branch. Back up the working tree and check git status first.
Extract the archive into the project root, keeping the src and tests directories.
Run npm ci, npm run lint, npm test, npm run build, npm audit --audit-level=high.
Do not push or merge until reviewed. Never publish the included rules alone on the
live application: old clients write orders directly and will stop working.

## Server integration (not yet configured)
Checkout and QR operations now fail closed without authenticated server access.
Firebase Admin SDK uses ADC. Set FIREBASE_PROJECT_ID to the isolated staging project
ID, FIRESTORE_DATABASE_ID to the actual database ID (usually (default)), 
GOOGLE_APPLICATION_CREDENTIALS to a protected ADC configuration file path, APP_URL
to the exact origin, OWNER_EMAIL to the intended verified owner email, and ideally
OWNER_UID to the verified owner UID. The existing owner email is also in the
rules and frontend; all three must be consistent. Staging must use a separate
Firebase web configuration as well. Prefer Workload Identity Federation for AWS;
if a temporary service-account key is unavoidable, use a dedicated narrowly
privileged account and a read-only mount outside the repository and Docker context.
Do not paste key material into chat or commit it. Admin SDK bypasses Firestore Rules,
so the server role checks and IAM configuration are critical. See
https://firebase.google.com/docs/admin/setup and
https://firebase.google.com/docs/firestore/security/test-rules-emulator

## Changes
- Firebase verified-user and live role/branch checks for protected API requests.
- Server-side pricing from branch, product and offer data. Transactional order creation,
  payment-state changes and loyalty reservation/refund/earn; client cannot supply totals.
- Direct Firestore order writes denied, customer self-edit of points denied.
- Role-gated QR signing and table version lookup. Manual table selection remains supported.
- Authenticated, branch-scoped websocket subscriptions with bounded lifetime; unauthenticated
  event publishing disabled. Firestore snapshots remain the live data source.
- Online Razorpay and custom email OTP are disabled. Firebase email verification remains.
- Guest feedback is private to management, not publicly listed.
- Several staff invite, table, expense, reservation and cash-register rule restrictions.

## Mandatory acceptance checklist
Before merging or deploying: use separate test Firebase resources / emulator and test
rules compilation, auth with verified and unverified accounts, owner and all staff roles,
branch isolation, invite claim, direct writes denied for prices/points/orders, invalid
and revoked QR, manual table, dine-in and takeaway, coupon/loyalty, POS and cash
settlement, rejection of unpaid/invalid transitions, cancelled order refund,
WebSocket connection and unauthorized joins, receipt printing, network retry behavior,
and private feedback. Verify normal workflow against a second branch. Verify UI price
matches final server receipt. Test the actual Docker build and Trivy scan.

## Known limits / remaining work
This is not a complete security audit. Public catalogue includes prep costs;
catalogue-wide permissions/stock and offers are not branch-granular. Client-written
audit summaries and service requests still require additional server-side hardening.
Manual table entry is not proof of physical presence. Rate limiting is per process/IP,
not distributed. Idempotency for a customer retry survives only within the current
mounted browser view; POS retries and reconciliation require work. No online payment
or refund workflow is provided; paid orders cannot be directly cancelled.
Existing loyalty balances and records must be reviewed for historical tampering.
Review existing staff records, IAM permissions, CSP/headers, secrets, MFA, application
logs, public metrics exposure, backups, data retention and dependency/container scans.
Rotate previously disclosed Docker Hub, DuckDNS and Jenkins agent secrets.

Tested in an isolated build workspace: TypeScript, 12 backend unit tests and production
frontend build; npm audit reported zero known vulnerabilities at the time of testing.
Build used a nonproduction placeholder Firebase configuration and existing base Vite
setup. No live Firebase, rule emulator, real browser checkout, or AWS deployment
was performed. Keep the current Nginx allowlist until all checks are complete.
