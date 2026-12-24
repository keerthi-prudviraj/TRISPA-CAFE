import crypto from 'node:crypto';
import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import express, { type Request, type Response, type NextFunction } from 'express';
import { createServer as createViteServer } from 'vite';
import { WebSocketServer, WebSocket } from 'ws';
import QRCode from 'qrcode';
import { z } from 'zod';
import dotenv from 'dotenv';
import { applicationDefault, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';

dotenv.config();

const PORT = Number(process.env.PORT || 3000);
const RUNTIME_DIR = path.resolve(process.cwd(), '.runtime');
const QR_KEY_FILE = path.join(RUNTIME_DIR, 'qr-signing.key');

export function loadOrCreateQrSecret(): { secret: string; source: 'env' | 'file' | 'memory' } {
  const envSecret = process.env.QR_SIGNING_SECRET?.trim();
  if (envSecret && envSecret.length >= 16) {
    return { secret: envSecret, source: 'env' };
  }
  try {
    if (fs.existsSync(QR_KEY_FILE)) {
      const existing = fs.readFileSync(QR_KEY_FILE, 'utf8').trim();
      if (existing.length >= 32) {
        return { secret: existing, source: 'file' };
      }
    }
    fs.mkdirSync(RUNTIME_DIR, { recursive: true, mode: 0o700 });
    const generated = crypto.randomBytes(32).toString('hex');
    fs.writeFileSync(QR_KEY_FILE, generated, { mode: 0o600, encoding: 'utf8' });
    return { secret: generated, source: 'file' };
  } catch {
    return { secret: crypto.randomBytes(32).toString('hex'), source: 'memory' };
  }
}

const qrSecretInfo = loadOrCreateQrSecret();
const QR_SIGNING_SECRET = qrSecretInfo.secret;
const hasPersistentQrSecret = qrSecretInfo.source === 'env' || qrSecretInfo.source === 'file';
const OWNER_EMAIL = (process.env.OWNER_EMAIL || '').trim().toLowerCase();
const hasResendEmail: boolean = false;
// Online checkout remains disabled until a verified settlement flow is implemented.
const hasRazorpay: boolean = false;
const hasRazorpayWebhook: boolean = false;

// --- Server-Side Security & Auth Primitives ---

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt$${salt}$${hash}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const parts = stored.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, hexHash] = parts;
  if (!salt || !hexHash) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(hexHash, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

interface OtpChallenge {
  otpHash: string;
  expiresAt: number;
  attempts: number;
  consumed: boolean;
}

const otpChallenges = new Map<string, OtpChallenge>();
const OTP_TTL_MS = 5 * 60_000;
const OTP_MAX_ATTEMPTS = 5;

function hmacOtp(email: string, code: string): string {
  return crypto
    .createHmac('sha256', QR_SIGNING_SECRET)
    .update(`${email.trim().toLowerCase()}:${code.trim()}`)
    .digest('hex');
}

export function createOtpChallenge(email: string, nowMs = Date.now()): { code: string; expiresAt: number } {
  const normalized = email.trim().toLowerCase();
  const code = String(crypto.randomInt(100000, 1000000));
  const expiresAt = nowMs + OTP_TTL_MS;
  otpChallenges.set(normalized, {
    otpHash: hmacOtp(normalized, code),
    expiresAt,
    attempts: 0,
    consumed: false,
  });
  return { code, expiresAt };
}

export function verifyOtpChallenge(
  email: string,
  code: string,
  nowMs = Date.now(),
): { ok: boolean; reason?: 'missing' | 'expired' | 'consumed' | 'locked' | 'invalid' } {
  const normalized = email.trim().toLowerCase();
  const entry = otpChallenges.get(normalized);
  if (!entry) return { ok: false, reason: 'missing' };
  if (entry.consumed) return { ok: false, reason: 'consumed' };
  if (nowMs > entry.expiresAt) {
    otpChallenges.delete(normalized);
    return { ok: false, reason: 'expired' };
  }
  if (entry.attempts >= OTP_MAX_ATTEMPTS) {
    return { ok: false, reason: 'locked' };
  }
  entry.attempts += 1;
  const candidate = Buffer.from(hmacOtp(normalized, code), 'hex');
  const expected = Buffer.from(entry.otpHash, 'hex');
  const match = candidate.length === expected.length && crypto.timingSafeEqual(candidate, expected);
  if (!match) {
    return { ok: false, reason: 'invalid' };
  }
  entry.consumed = true;
  otpChallenges.delete(normalized);
  return { ok: true };
}

export interface SessionClaims {
  uid: string;
  email: string;
  role: 'customer' | 'owner' | 'admin' | 'kitchen' | 'waiter' | 'cashier';
  branchId?: string;
  iat: number;
  exp: number;
}

export function signSessionToken(
  claims: Omit<SessionClaims, 'iat' | 'exp'>,
  ttlSeconds = 12 * 3600,
  nowSec = Math.floor(Date.now() / 1000),
): string {
  const full: SessionClaims = { ...claims, iat: nowSec, exp: nowSec + ttlSeconds };
  const body = Buffer.from(JSON.stringify(full), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', QR_SIGNING_SECRET).update(`sess.${body}`).digest('base64url');
  return `${body}.${sig}`;
}

export function verifySessionToken(token: string, nowSec = Math.floor(Date.now() / 1000)): SessionClaims | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  if (!body || !sig) return null;
  const expected = crypto.createHmac('sha256', QR_SIGNING_SECRET).update(`sess.${body}`).digest('base64url');
  const a = Buffer.from(sig, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const decoded = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as SessionClaims;
    if (!decoded || typeof decoded.uid !== 'string' || typeof decoded.exp !== 'number') return null;
    if (nowSec >= decoded.exp) return null;
    return decoded;
  } catch {
    return null;
  }
}

export function checkRolePermission(
  role: SessionClaims['role'],
  allowedRoles: SessionClaims['role'][],
  actorBranchId?: string,
  targetBranchId?: string,
): boolean {
  if (!allowedRoles.includes(role)) return false;
  if (role === 'owner') return true;
  if (targetBranchId && actorBranchId !== targetBranchId) return false;
  return true;
}

export function calculateOrderTotals(input: {
  items: { unitPrice: number; qty: number; addonTotal?: number }[];
  taxRatePercent: number;
  discountAmount: number;
  loyaltyPointsRedeemed: number;
}) {
  const rawSubtotal = input.items.reduce(
    (sum, item) => sum + (item.unitPrice + (item.addonTotal || 0)) * item.qty,
    0,
  );
  const subtotal = Math.round(rawSubtotal * 100) / 100;
  const loyaltyValue = Math.min(input.loyaltyPointsRedeemed, Math.floor(subtotal * 0.5));
  const discountAmount = Math.min(subtotal, Math.round((input.discountAmount + loyaltyValue) * 100) / 100);
  const taxable = Math.max(0, subtotal - discountAmount);
  const taxAmount = Math.round(taxable * (input.taxRatePercent / 100) * 100) / 100;
  const totalAmount = Math.round((taxable + taxAmount) * 100) / 100;
  return { subtotal, discountAmount, taxable, taxAmount, totalAmount };
}

// Idempotency store for webhook event IDs & processed order keys
const processedWebhookEvents = new Set<string>();
const verifiedPayments = new Map<string, { orderId: string; paymentId: string; verifiedAt: string }>();

// Prometheus counters
const metrics = {
  httpRequestsTotal: 0,
  httpErrorsTotal: 0,
  wsMessagesBroadcast: 0,
  qrTokensSigned: 0,
  startedAt: Date.now(),
};

// Lightweight sliding-window rate limiter per IP
function rateLimit(maxPerMinute = 120) {
  const buckets = new Map<string, { count: number; resetAt: number }>();
  let lastCleanup = 0;
  return (req: Request, res: Response, next: NextFunction) => {
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const now = Date.now();
    if (now - lastCleanup > 60_000) {
      for (const [key, value] of buckets) if (value.resetAt <= now) buckets.delete(key);
      lastCleanup = now;
    }
    let bucket = buckets.get(ip);
    if (!bucket || bucket.resetAt <= now) {
      if (buckets.size >= 10_000 && !buckets.has(ip)) {
        res.status(429).json({ error: 'Please retry later.' }); return;
      }
      bucket = { count: 0, resetAt: now + 60_000 };
      buckets.set(ip, bucket);
    }
    if (++bucket.count > maxPerMinute) {
      res.setHeader('Retry-After', '60');
      res.status(429).json({ error: 'Too many requests. Please slow down.' }); return;
    }
    next();
  };
}

// HMAC helpers for tamper-resistant QR tokens
export function signQrPayload(branchId: string, tableId: string, tableNumber: string, qrVersion: number): string {
  const payload = Buffer.from(
    JSON.stringify({ branchId, tableId, tableNumber, qrVersion, iat: Math.floor(Date.now() / 1000) }),
    'utf8',
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', QR_SIGNING_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

export function verifyQrToken(token: string): { branchId: string; tableId: string; tableNumber: string; qrVersion: number } | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  if (!payload || !sig) return null;
  const expected = crypto.createHmac('sha256', QR_SIGNING_SECRET).update(payload).digest('base64url');
  const sigBuf = Buffer.from(sig, 'utf8');
  const expectedBuf = Buffer.from(expected, 'utf8');
  if (sigBuf.length !== expectedBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) return null;
  try {
    const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (
      typeof decoded.branchId === 'string' &&
      typeof decoded.tableId === 'string' &&
      typeof decoded.tableNumber === 'string' &&
      typeof decoded.qrVersion === 'number'
    ) {
      return decoded;
    }
    return null;
  } catch {
    return null;
  }
}

export function verifyRazorpaySignature(orderId: string, paymentId: string, signature: string, secret: string): boolean {
  const expected = crypto.createHmac('sha256', secret).update(`${orderId}|${paymentId}`).digest('hex');
  const a = Buffer.from(signature, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function verifyWebhookSignature(rawBody: string, signature: string, secret: string): boolean {
  const expected = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
  const a = Buffer.from(signature, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

// Validation schemas
const qrSignSchema = z.object({
  branchId: z.string().regex(/^[a-zA-Z0-9_-]{1,64}$/),
  tableId: z.string().regex(/^[a-zA-Z0-9_-]{1,64}$/),
  tableNumber: z.string().min(1).max(20),
  qrVersion: z.number().int().min(1).max(10000),
  origin: z.string().url().optional(),
});

const orderTotalSchema = z.object({
  items: z
    .array(
      z.object({
        productId: z.string().min(1).max(80),
        unitPrice: z.number().min(0).max(50000),
        qty: z.number().int().min(1).max(100),
        addonTotal: z.number().min(0).max(10000).default(0),
      }),
    )
    .min(1)
    .max(40),
  taxRatePercent: z.number().min(0).max(40).default(5),
  discountAmount: z.number().min(0).max(100000).default(0),
  loyaltyPointsRedeemed: z.number().int().min(0).max(10000).default(0),
});

const createPaymentSchema = z.object({
  amountInRupees: z.number().positive().max(500000),
  receipt: z.string().min(3).max(40),
  notes: z.record(z.string(), z.string()).optional(),
});

const verifyPaymentSchema = z.object({
  razorpay_order_id: z.string().min(4).max(100),
  razorpay_payment_id: z.string().min(4).max(100),
  razorpay_signature: z.string().min(16).max(256),
});

const otpSendSchema = z.object({
  channel: z.enum(['email', 'sms']),
  destination: z.string().min(5).max(180),
});

const broadcastSchema = z.object({
  channel: z.string().min(1).max(80),
  type: z.string().min(1).max(60),
  payload: z.record(z.string(), z.unknown()),
});

// Privileged database access is available only to the local backend.
class ApiError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

type Actor = { uid: string; email: string; name: string; role: SessionClaims['role']; branchId?: string };
function adminServices() {
  const projectId = process.env.FIREBASE_PROJECT_ID?.trim();
  if (!projectId || !process.env.GOOGLE_APPLICATION_CREDENTIALS) {
    throw new ApiError(503, 'Server authentication is not configured.');
  }
  const app = getApps()[0] || initializeApp({ credential: applicationDefault(), projectId });
  return { auth: getAuth(app), db: getFirestore(app, process.env.FIRESTORE_DATABASE_ID || '(default)') };
}
async function authenticate(token: string): Promise<Actor> {
  if (!token || token.length > 16384) throw new ApiError(401, 'Sign in required.');
  const { auth, db } = adminServices();
  let claims;
  try { claims = await auth.verifyIdToken(token, true); }
  catch { throw new ApiError(401, 'Invalid or expired sign-in.'); }
  if (!claims.email_verified || !claims.email) throw new ApiError(403, 'Verify your email before continuing.');
  const email = claims.email.toLowerCase();
  const actor: Actor = { uid: claims.uid, email, name: claims.name || email.split('@')[0], role: 'customer' };
  if (OWNER_EMAIL && email === OWNER_EMAIL && (!process.env.OWNER_UID || claims.uid === process.env.OWNER_UID)) {
    actor.role = 'owner'; return actor;
  }
  const role = (await db.collection('staffRoles').doc(claims.uid).get()).data();
  if (role?.active === true && role.uid === claims.uid && role.email?.toLowerCase() === email &&
      ['owner', 'admin', 'kitchen', 'waiter', 'cashier'].includes(role.role)) {
    actor.role = role.role; actor.branchId = role.branchId;
  }
  return actor;
}
function requestActor(req: Request) {
  const header = req.get('authorization') || '';
  return authenticate(header.startsWith('Bearer ') ? header.slice(7) : '');
}
function branchAccess(actor: Actor, branchId: string, roles: SessionClaims['role'][]) {
  return checkRolePermission(actor.role, roles, actor.branchId, branchId);
}
function apiFailure(res: Response, error: unknown) {
  if (error instanceof ApiError) { res.status(error.status).json({ error: error.message }); return; }
  metrics.httpErrorsTotal += 1;
  console.error('Privileged API request failed');
  res.status(500).json({ error: 'Unable to complete request. Please retry.' });
}
const idSchema = z.string().regex(/^[A-Za-z0-9_-]{1,128}$/);
const orderIntentSchema = z.object({
  requestId: idSchema,
  mode: z.enum(['customer', 'pos']),
  branchId: idSchema,
  orderType: z.enum(['dine_in', 'takeaway', 'counter']),
  tableId: idSchema.optional(),
  tableNumber: z.string().min(1).max(24).optional(),
  items: z.array(z.object({
    productId: idSchema, qty: z.number().int().min(1).max(100),
    variant: z.enum(['Regular','Large']).optional(),
    instructions: z.string().max(200).optional(),
  })).min(1).max(40),
  notes: z.string().max(400).optional(),
  couponCode: z.string().max(40).optional(),
  loyaltyRedeemed: z.number().int().min(0).max(10000).default(0),
  posDiscountPercent: z.number().min(0).max(50).default(0),
  paymentMethod: z.enum(['cash','upi_counter','card_counter','split']),
}).strict();
export function trustedUnitPrice(price: number, discount: number, variant?: string, pos = false) {
  if (!Number.isFinite(price) || price < 0 || price > 50000 ||
      !Number.isFinite(discount) || discount < 0 || discount > 90 ||
      (variant && !['Regular','Large'].includes(variant))) throw new ApiError(400, 'Invalid catalog price.');
  return (pos ? price : Math.round(price * (1 - discount / 100))) + (variant === 'Large' ? 30 : 0);
}
export function orderTransitionAllowed(role: SessionClaims['role'], existingStatus: string, next: string, own: boolean) {
  if (role === 'customer') return own && existingStatus === 'Order Placed' && next === 'Cancelled';
  if (['owner','admin','cashier'].includes(role) && next === 'Completed')
    return ['Order Placed','Accepted','Preparing','Partially Ready','Ready','Served'].includes(existingStatus);
  if (['owner','admin','waiter'].includes(role) && next === 'Served')
    return ['Ready','Partially Ready'].includes(existingStatus);
  if (['owner','admin','kitchen'].includes(role)) {
    return (existingStatus === 'Order Placed' && ['Accepted','Preparing','Ready'].includes(next)) ||
      (existingStatus === 'Accepted' && ['Preparing','Ready'].includes(next)) ||
      (['Preparing','Partially Ready'].includes(existingStatus) && next === 'Ready');
  }
  return false;
}
const paymentMethods = ['cash','upi_counter','card_counter','split'] as const;

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  // Security headers compatible with iframe preview
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    metrics.httpRequestsTotal += 1;
    next();
  });

  // Preserve raw body for Razorpay webhook signature verification
  app.use(
    express.json({
      limit: '256kb',
      verify: (req: Request & { rawBody?: string }, _res, buf) => {
        req.rawBody = buf.toString('utf8');
      },
    }),
  );

  // HTTP server + real WebSocket server on same port (3000)
  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 4096, perMessageDeflate: false });

  const rooms = new Map<string, Set<WebSocket>>();
  const clientRooms = new WeakMap<WebSocket, Set<string>>();

  function joinRoom(ws: WebSocket, room: string) {
    if (!rooms.has(room)) rooms.set(room, new Set());
    rooms.get(room)!.add(ws);
    if (!clientRooms.has(ws)) clientRooms.set(ws, new Set());
    clientRooms.get(ws)!.add(room);
  }

  function leaveAllRooms(ws: WebSocket) {
    const joined = clientRooms.get(ws);
    if (!joined) return;
    for (const room of joined) {
      const set = rooms.get(room);
      if (set) {
        set.delete(ws);
        if (set.size === 0) rooms.delete(room);
      }
    }
    joined.clear();
  }

  function broadcastToRoom(room: string, message: Record<string, unknown>) {
    const encoded = JSON.stringify({ ...message, timestamp: new Date().toISOString() });
    const targets = new Set<WebSocket>();
    const roomSet = rooms.get(room);
    if (roomSet) roomSet.forEach((ws) => targets.add(ws));
    for (const ws of targets) {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(encoded);
        metrics.wsMessagesBroadcast += 1;
      }
    }
  }

  wss.on('connection', (ws, req) => {
    const origin = req.headers.origin;
    const expectedOrigin = process.env.APP_URL?.replace(/\/$/, '');
    if (wss.clients.size > 150 || (expectedOrigin && origin !== expectedOrigin)) { ws.close(1008); return; }
    let authenticating = false;
    let authenticated = false;
    const deadline = setTimeout(() => ws.close(1008), 10_000);
    const expiry = setTimeout(() => ws.close(1000), 5 * 60_000);
    ws.on('message', async (raw) => {
      if (authenticating) return;
      try {
        const msg = JSON.parse(String(raw));
        if (!authenticated && msg.type === 'authenticate' && typeof msg.token === 'string' &&
            typeof msg.room === 'string' && /^branch:[A-Za-z0-9_-]{1,128}$/.test(msg.room)) {
          authenticating = true;
          const actor = await authenticate(msg.token);
          if (!branchAccess(actor, msg.room.slice(7), ['owner','admin','kitchen','waiter','cashier'])) {
            ws.close(1008); return;
          }
          if (ws.readyState !== WebSocket.OPEN) return;
          authenticated = true;
          clearTimeout(deadline);
          joinRoom(ws, msg.room);
          ws.send(JSON.stringify({ type: 'connection:ready' }));
        }
      } catch { ws.close(1008); }
      finally { authenticating = false; }
    });
    const cleanup = () => { clearTimeout(deadline); clearTimeout(expiry); leaveAllRooms(ws); };
    ws.on('close', cleanup);
    ws.on('error', cleanup);
  });

  // --- API Routes ---

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'TRISPA CAFÉ API',
      uptimeSeconds: Math.floor((Date.now() - metrics.startedAt) / 1000),
      integrations: {
        qrSigning: { configured: true, persistentSecret: hasPersistentQrSecret, source: qrSecretInfo.source },
        ownerProvisioning: { configured: Boolean(OWNER_EMAIL) },
        emailOtp: { configured: hasResendEmail, provider: hasResendEmail ? 'resend' : 'firebase-auth-link' },
        razorpay: { configured: hasRazorpay, webhookConfigured: hasRazorpayWebhook },
        firebase: { configured: Boolean(process.env.FIREBASE_PROJECT_ID && process.env.GOOGLE_APPLICATION_CREDENTIALS) },
        websocket: { activeClients: wss.clients.size },
      },
    });
  });

  app.get('/api/auth/status', (_req, res) => {
    res.json({
      ownerConfigured: Boolean(OWNER_EMAIL),
      emailOtpConfigured: hasResendEmail,
      authProviders: ['google', 'email_password'],
      verificationMethod: hasResendEmail ? 'email_otp' : 'firebase_email_verification',
    });
  });

  app.get('/api/metrics', (_req, res) => {
    const uptime = Math.floor((Date.now() - metrics.startedAt) / 1000);
    const body = [
      '# HELP trispa_http_requests_total Total HTTP requests handled',
      '# TYPE trispa_http_requests_total counter',
      `trispa_http_requests_total ${metrics.httpRequestsTotal}`,
      '# HELP trispa_http_errors_total Total HTTP error responses',
      '# TYPE trispa_http_errors_total counter',
      `trispa_http_errors_total ${metrics.httpErrorsTotal}`,
      '# HELP trispa_ws_clients_active Active WebSocket connections',
      '# TYPE trispa_ws_clients_active gauge',
      `trispa_ws_clients_active ${wss.clients.size}`,
      '# HELP trispa_ws_messages_broadcast_total Total WebSocket events broadcast',
      '# TYPE trispa_ws_messages_broadcast_total counter',
      `trispa_ws_messages_broadcast_total ${metrics.wsMessagesBroadcast}`,
      '# HELP trispa_qr_tokens_signed_total Signed QR tokens generated',
      '# TYPE trispa_qr_tokens_signed_total counter',
      `trispa_qr_tokens_signed_total ${metrics.qrTokensSigned}`,
      '# HELP trispa_uptime_seconds Server uptime in seconds',
      '# TYPE trispa_uptime_seconds gauge',
      `trispa_uptime_seconds ${uptime}`,
    ].join('\n');
    res.setHeader('Content-Type', 'text/plain; version=0.0.4');
    res.send(body + '\n');
  });

  // Only authoritative server mutations may broadcast.
  app.post('/api/events/broadcast', (_req, res) => {
    res.status(410).json({ error: 'Client event broadcast is disabled.' });
  });

  // Server-signed tamper-resistant table QR code generator
  app.post('/api/qr/sign', rateLimit(60), async (req, res) => {
    const parsed = qrSignSchema.safeParse(req.body);
    if (!parsed.success) {
      metrics.httpErrorsTotal += 1;
      res.status(400).json({ error: 'Invalid table QR parameters' });
      return;
    }
    try {
      const actor = await requestActor(req);
      const { branchId, tableId, tableNumber, qrVersion } = parsed.data;
      if (!branchAccess(actor, branchId, ['owner','admin'])) throw new ApiError(403, 'QR management denied.');
      const table = (await adminServices().db.collection('tables').doc(tableId).get()).data();
      if (!table || table.branchId !== branchId || table.number !== tableNumber ||
          table.qrVersion !== qrVersion || table.qrActive !== true) throw new ApiError(400, 'Table QR is inactive or outdated.');
      const token = signQrPayload(branchId, tableId, tableNumber, qrVersion);
      const baseOrigin = process.env.APP_URL;
      if (!baseOrigin) throw new ApiError(503, 'Application URL not configured.');
      const qrUrl = `${baseOrigin.replace(/\/$/, '')}/menu?qr=${encodeURIComponent(token)}`;
      const qrDataUrl = await QRCode.toDataURL(qrUrl, {
        width: 512,
        margin: 2,
        color: { dark: '#16382D', light: '#FFFFFF' },
      });
      metrics.qrTokensSigned += 1;
      res.json({ token, qrUrl, qrDataUrl, persistentSecret: hasPersistentQrSecret });
    } catch (error) { apiFailure(res, error); }
  });

  app.post('/api/qr/verify', rateLimit(120), async (req, res) => {
    const token = typeof req.body?.token === 'string' ? req.body.token : '';
    if (!token || token.length > 512) {
      res.status(400).json({ valid: false, error: 'Missing or invalid QR token' });
      return;
    }
    const decoded = verifyQrToken(token);
    if (!decoded) {
      res.status(401).json({ valid: false, error: 'QR token signature verification failed or token expired.' });
      return;
    }
    try {
      const table = (await adminServices().db.collection('tables').doc(decoded.tableId).get()).data();
      if (!table || table.branchId !== decoded.branchId || table.number !== decoded.tableNumber ||
          table.qrVersion !== decoded.qrVersion || table.qrActive !== true) {
        res.status(401).json({ valid: false, error: 'QR no longer active.' }); return;
      }
      res.json({ valid: true, ...decoded });
    } catch (error) { apiFailure(res, error); }
  });

  app.post('/api/orders/validate-total', (_req, res) => res.status(410).json({ error: 'Use secure checkout.' }));
  app.post(['/api/payments/create-order','/api/payments/verify','/api/payments/webhook'], (_req, res) =>
    res.status(503).json({ configured: false, error: 'Online checkout is disabled pending verified payment integration.' }));

  app.post('/api/orders', rateLimit(20), async (req, res) => {
    try {
      const actor = await requestActor(req);
      const input = orderIntentSchema.parse(req.body);
      const pos = input.mode === 'pos';
      if (pos && !branchAccess(actor, input.branchId, ['owner','admin','cashier'])) throw new ApiError(403, 'POS access denied.');
      if (!pos && (input.orderType === 'counter' || input.paymentMethod !== 'cash' || input.posDiscountPercent !== 0))
        throw new ApiError(403, 'Invalid customer payment or order type.');
      if (pos && (input.loyaltyRedeemed || input.couponCode)) throw new ApiError(400, 'POS discounts use the authorized discount field.');
      if (input.orderType === 'dine_in' && !input.tableId && !input.tableNumber) throw new ApiError(400, 'Select a table.');
      if (input.orderType !== 'dine_in' && (input.tableId || input.tableNumber)) throw new ApiError(400, 'Unexpected table.');
      const { db } = adminServices();
      const intentHash = crypto.createHash('sha256').update(JSON.stringify(input)).digest('hex');
      const id = 'ord-' + crypto.createHash('sha256').update(actor.uid + ':' + input.requestId).digest('hex').slice(0, 40);
      const ref = db.collection('orders').doc(id);
      const order = await db.runTransaction(async tx => {
        const prev = await tx.get(ref);
        if (prev.exists) {
          const prior = prev.data()!;
          if (prior.customerId !== actor.uid) throw new ApiError(403, 'Order access denied.');
          if (prior.intentHash !== intentHash) throw new ApiError(409, 'Checkout request changed. Start a new order.');
          return prior;
        }
        const branch = (await tx.get(db.collection('branches').doc(input.branchId))).data();
        if (!branch?.active || !Number.isFinite(branch.taxRatePercent) || branch.taxRatePercent < 0 || branch.taxRatePercent > 40)
          throw new ApiError(400, 'Branch unavailable.');
        const profileRef = db.collection('users').doc(actor.uid);
        const profile = (await tx.get(profileRef)).data();
        let tableRef: FirebaseFirestore.DocumentReference | undefined;
        let table: FirebaseFirestore.DocumentData | undefined;
        if (input.orderType === 'dine_in') {
          if (input.tableId) {
            tableRef = db.collection('tables').doc(input.tableId);
            table = (await tx.get(tableRef)).data();
          } else {
            const result = await tx.get(db.collection('tables').where('branchId','==',input.branchId)
              .where('number','==',input.tableNumber!.padStart(2,'0')).limit(2));
            if (result.size === 1) { tableRef = result.docs[0].ref; table = result.docs[0].data(); }
          }
          if (!table || table.branchId !== input.branchId || table.status === 'Inactive' ||
              (input.tableNumber && table.number !== input.tableNumber.padStart(2,'0'))) throw new ApiError(400, 'Invalid table.');
        }
        const items = [];
        for (const item of input.items) {
          const product = (await tx.get(db.collection('products').doc(item.productId))).data();
          if (!product?.available || typeof product.name !== 'string' || typeof product.station !== 'string')
            throw new ApiError(400, 'A selected item is unavailable.');
          const unitPrice = trustedUnitPrice(product.price, product.discountPercent ?? 0, item.variant, pos);
          items.push({ productId: item.productId, name: product.name, station: product.station,
            qty: item.qty, unitPrice, itemStatus: 'Queued',
            ...(item.variant ? { variant: item.variant } : {}),
            ...(item.instructions ? { instructions: item.instructions } : {}),
            ...(typeof product.prepCost === 'number' ? { prepCost: product.prepCost } : {}) });
        }
        const subtotal = items.reduce((a,b) => a + b.qty*b.unitPrice, 0);
        if (subtotal > 500000) throw new ApiError(400, 'Order exceeds limit.');
        let discount = pos ? Math.round(subtotal * input.posDiscountPercent / 100) : 0;
        if (input.couponCode) {
          const offers = await tx.get(db.collection('offers').where('code','==',input.couponCode.trim().toUpperCase()).limit(10));
          const offer = offers.docs.map(d => d.data()).find(o => o.active && (!o.branchId || o.branchId === input.branchId) &&
            (!o.expiresAt || Date.parse(o.expiresAt) > Date.now()) && subtotal >= o.minOrderAmount);
          if (!offer || !Number.isFinite(offer.value) || offer.value < 0 ||
              (offer.discountType === 'percentage' && offer.value > 100)) throw new ApiError(400, 'Coupon unavailable.');
          discount = offer.discountType === 'percentage' ? Math.round(subtotal * offer.value / 100) : Math.min(subtotal, offer.value);
        }
        const balance = Number.isSafeInteger(profile?.loyaltyPoints) ? Math.max(0, profile!.loyaltyPoints) : 0;
        if (input.loyaltyRedeemed > Math.min(balance, Math.floor(subtotal * .25), Math.max(0, Math.floor(subtotal-discount))))
          throw new ApiError(400, 'Insufficient or invalid loyalty redemption.');
        const totals = calculateOrderTotals({ items, taxRatePercent: branch.taxRatePercent, discountAmount: discount, loyaltyPointsRedeemed: input.loyaltyRedeemed });
        const now = new Date().toISOString();
        const code = crypto.randomBytes(6).toString('hex').toUpperCase();
        const result = { id, orderNumber: (pos ? 'POS-' : 'TC-') + code, invoiceNumber: 'INV-' + now.slice(0,4) + '-' + code,
          branchId: input.branchId, orderType: input.orderType, customerId: actor.uid,
          customerName: pos ? 'Walk-in Guest' : String(profile?.fullName || actor.name).slice(0,120),
          status: 'Order Placed', paymentMethod: input.paymentMethod, paymentStatus: pos ? 'paid' : 'pending',
          ...(pos ? { paymentRef: 'COUNTER-' + code } : {}),
          subtotal: totals.subtotal, discountAmount: totals.discountAmount, taxAmount: totals.taxAmount, totalAmount: totals.totalAmount,
          loyaltyRedeemed: input.loyaltyRedeemed, ...(input.couponCode ? { couponCode: input.couponCode } : {}),
          ...(input.notes ? { notes: input.notes } : {}), ...(table && tableRef ? { tableId: tableRef.id, tableNumber: table.number } : {}),
          items, createdAt: now, updatedAt: now, idempotencyKey: input.requestId, intentHash };
        tx.create(ref, result);
        if (tableRef) tx.update(tableRef, { status: 'Order Placed', updatedAt: now });
        if (input.loyaltyRedeemed && profile) tx.update(profileRef, { loyaltyPoints: balance - input.loyaltyRedeemed, updatedAt: now });
        return result;
      });
      broadcastToRoom('branch:' + order.branchId, { type: 'order:created', payload: { orderId: order.id, status: order.status } });
      res.json(order);
    } catch (error) {
      if (error instanceof z.ZodError) res.status(400).json({ error: 'Invalid checkout request.' });
      else apiFailure(res, error);
    }
  });

  app.patch('/api/orders/:id/status', rateLimit(60), async (req, res) => {
    try {
      const actor = await requestActor(req);
      const id = idSchema.parse(req.params.id);
      const input = z.object({ status: z.enum(['Accepted','Preparing','Ready','Served','Completed','Cancelled']),
        paymentMethod: z.enum(paymentMethods).optional() }).strict().parse(req.body);
      const { db } = adminServices();
      const ref = db.collection('orders').doc(id);
      const result = await db.runTransaction(async tx => {
        const order = (await tx.get(ref)).data();
        if (!order) throw new ApiError(404, 'Order not found.');
        const own = order.customerId === actor.uid;
        if (actor.role !== 'customer' && !branchAccess(actor, order.branchId, ['owner','admin','kitchen','waiter','cashier']))
          throw new ApiError(403, 'Branch access denied.');
        if (!orderTransitionAllowed(actor.role, order.status, input.status, own))
          throw new ApiError(403, 'Order status change not permitted.');
        if (input.status === 'Cancelled' && order.paymentStatus !== 'pending') throw new ApiError(400, 'Paid orders require support.');
        if (input.status === 'Completed' && order.paymentStatus !== 'paid' && !input.paymentMethod) throw new ApiError(400, 'Confirm counter payment.');
        if (input.status !== 'Completed' && input.paymentMethod) throw new ApiError(403, 'Payment modification denied.');
        const profileRef = db.collection('users').doc(order.customerId);
        const shouldRefund = input.status === 'Cancelled' && Number(order.loyaltyRedeemed) > 0;
        const shouldEarn = input.status === 'Completed' && order.paymentStatus === 'pending';
        const profile = shouldRefund || shouldEarn ? (await tx.get(profileRef)).data() : undefined;
        const now = new Date().toISOString();
        const patch: Record<string, unknown> = { status: input.status, updatedAt: now };
        if (shouldEarn) Object.assign(patch, { paymentStatus:'paid', paymentMethod: input.paymentMethod, paymentRef:'COUNTER-' + crypto.randomBytes(8).toString('hex') });
        tx.update(ref, patch);
        if (profile) {
          const balance = Number.isSafeInteger(profile.loyaltyPoints) ? Math.max(0, profile.loyaltyPoints) : 0;
          const adjustment = shouldRefund ? Number(order.loyaltyRedeemed) : Math.floor(Number(order.totalAmount) / 50);
          if (Number.isSafeInteger(adjustment) && adjustment >= 0)
            tx.update(profileRef, { loyaltyPoints: Math.min(1000000, balance + adjustment), updatedAt: now });
        }
        return { branchId: order.branchId, status: input.status };
      });
      broadcastToRoom('branch:' + result.branchId, { type: 'order:updated', payload: { orderId: id, status: result.status } });
      res.json({ ok:true });
    } catch (error) {
      if (error instanceof z.ZodError) res.status(400).json({ error: 'Invalid status request.' });
      else apiFailure(res, error);
    }
  });

  app.post(['/api/auth/otp/send','/api/auth/otp/verify'], (_req,res) =>
    res.status(503).json({ configured:false, error:'Use Firebase email verification.' }));

  // Backwards-compatible verification guidance endpoint
  app.post('/api/otp/send', rateLimit(15), (req, res) => {
    const parsed = otpSendSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid verification destination.' });
      return;
    }
    res.status(200).json({
      configured: true,
      provider: hasResendEmail ? 'resend' : 'firebase-auth',
      message: hasResendEmail
        ? 'Use POST /api/auth/otp/send to dispatch a 6-digit email verification code.'
        : 'Verification emails and password resets are handled directly through Firebase Authentication.',
    });
  });

  // OpenAPI documentation JSON
  app.get('/api/docs/openapi.json', (_req, res) => {
    res.json({
      openapi: '3.1.0',
      info: {
        title: 'TRISPA CAFÉ API',
        version: '1.0.0',
        description: 'Authenticated cafe ordering and signed table QR API. Online payment is disabled.',
      },
      paths: {
        '/api/health': { get: { summary: 'System health and integration readiness check' } },
        '/api/metrics': { get: { summary: 'Prometheus text metrics endpoint' } },
        '/api/qr/sign': { post: { summary: 'Generate HMAC-SHA256 signed table QR code image and URL' } },
        '/api/qr/verify': { post: { summary: 'Verify signed table QR token' } },
        '/api/orders': { post: { summary: 'Authenticated checkout; server-calculated totals' } },
        '/api/orders/{id}/status': { patch: { summary: 'Authenticated role-scoped order update' } },
        
        
        
        '/api/otp/send': { post: { summary: 'Authentication verification guidance endpoint (handled via Firebase Auth)' } },
        
      },
    });
  });

  app.use('/api', (_req, res) => res.status(404).json({ error: 'API route not found.' }));

  // Serve Vite dev middleware in development or built dist/ in production
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`TRISPA CAFÉ server running on http://0.0.0.0:${PORT}`);
  });
}

// Avoid auto-starting listener when imported in automated unit tests
if (process.env.TRISPA_TEST_MODE !== '1') {
  startServer().catch((err) => {
    console.error('Failed to start TRISPA CAFÉ server:', err);
    process.exit(1);
  });
}

