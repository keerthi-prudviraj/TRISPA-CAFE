# TRISPA CAFÉ — Smart Multi-Branch Café Management System

**Tagline:** *Five Hearts. One Brew.*

TRISPA CAFÉ is a full-stack Indian café ordering and hospitality management platform supporting table-specific signed QR ordering, live kitchen station routing, waiter service alerts, cashier POS billing, ingredient-level inventory costing, and executive owner analytics.

## Architecture Overview

```text
Customer Phone / Staff Browsers (React 19 + TypeScript + Vite + Tailwind CSS)
        │
        ├── HTTPS REST + WebSocket (/ws) ──▶ Express Server (server.ts, port 3000)
        │                                     ├── HMAC-SHA256 QR signing (/api/qr/*)
        │                                     ├── Server total validation (/api/orders/validate-total)
        │                                     ├── Razorpay API & webhooks (/api/payments/*)
        │                                     ├── Prometheus metrics (/api/metrics)
        │                                     └── OpenAPI spec (/api/docs/openapi.json)
        │
        └── Firebase SDK (Google Auth + Cloud Firestore Enterprise with hardened rules)
```

## Key Portals

| Route | Role | Capabilities |
| :--- | :--- | :--- |
| `/` & `/menu` | Customer | Browse 39 multilingual items (English, తెలుగు, हिन्दी), scan signed QR code, customize items, call waiter, checkout |
| `/account` & `/track/:id` | Customer | Google sign-in, order history, live tracking, reorder, loyalty points, printable GST-ready receipts |
| `/owner` | Owner | Multi-branch revenue charts, net profit estimate, operating expenses, CSV export, staff RBAC, service readiness |
| `/admin` | Branch Admin | Product CRUD, tables & signed PNG QR generator/rotator, inventory alerts, offers, explicit Firestore seeding |
| `/kitchen` | Kitchen | Real-time KDS, 7 station filters, audible Web Audio chime, delayed ticket alerts, out-of-stock toggle |
| `/waiter` | Waiter | Ready pickup queue, live table service calls (water/tissue/assistance/bill), table status board |
| `/cashier` | Cashier | Counter POS ordering, table settlement (Cash/UPI/Card), daily cash register open/close reconciliation |

## Local Setup

### Linux / macOS
```bash
cp .env.example .env
npm install
npm run lint
npm test
npm run dev
```

### Windows PowerShell
```powershell
Copy-Item .env.example .env
npm install
npm run lint
npm test
npm run dev
```

### Docker Compose
```bash
cp .env.example .env
docker compose up --build
```

## Native Startup (Zero Mandatory External Credentials)

The app starts cleanly using **Firebase Authentication**, **Cloud Firestore**, and an Express + WebSocket backend without requiring PostgreSQL, Redis, SMTP, or SMS credentials.

- **QR Signing Secret**: Automatically generates and persists a 256-bit key in `.runtime/qr-signing.key` (outside the client bundle) on first boot. You may optionally override it via `QR_SIGNING_SECRET`.
- **Authentication**: Supports **Google Sign-In** and **Email/Password** registration, password resets, and verification emails through Firebase Authentication. To enable Email/Password registration, open your Firebase Console → **Authentication** → **Sign-in method** → enable **Email/Password**.
- **Payments**: Genuine **Cash at Counter** ordering works out of the box. Live Razorpay checkout activates automatically when you add `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, and `RAZORPAY_WEBHOOK_SECRET` as server-side secrets. Online payments are never simulated.

Verify live integration status anytime at `GET /api/health` or inside the **Owner Portal → Service Readiness** panel.

## Security & Rules Review

Before launching broadly to customers, review `firestore.rules` and `firebase-blueprint.json` to ensure branch access boundaries, tax rates, and GST invoice numbers reflect your registered legal entity.

## Initial Database Seed

Sign in to `/admin` with the verified owner account (`227r1a0598@cmrtc.ac.in`) and click **Initialize Firestore Seed** to populate branches, categories, 39 menu products, dining tables, offers, and starting inventory in Firestore.
