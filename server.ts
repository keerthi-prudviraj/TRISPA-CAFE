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
const OWNER_EMAIL = (process.env.OWNER_EMAIL || 'keerthiprudvi599@gmail.com').trim().toLowerCase();
const hasResendEmail = Boolean(process.env.RESEND_API_KEY && process.env.EMAIL_FROM);
const hasRazorpay = Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET);
const hasRazorpayWebhook = Boolean(process.env.RAZORPAY_WEBHOOK_SECRET);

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
  if (targetBranchId && actorBranchId && actorBranchId !== targetBranchId) return false;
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
const rateBuckets = new Map<string, { count: number; resetAt: number }>();
function rateLimit(maxPerMinute = 120) {
  return (req: Request, res: Response, next: NextFunction) => {
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const now = Date.now();
    const bucket = rateBuckets.get(ip);
    if (!bucket || now > bucket.resetAt) {
      rateBuckets.set(ip, { count: 1, resetAt: now + 60_000 });
      next();
      return;
    }
    bucket.count += 1;
    if (bucket.count > maxPerMinute) {
      res.status(429).json({ error: 'Too many requests. Please slow down and try again shortly.' });
      return;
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
  const wss = new WebSocketServer({ server, path: '/ws' });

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
    const allSet = rooms.get('all');
    if (allSet) allSet.forEach((ws) => targets.add(ws));
    for (const ws of targets) {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(encoded);
        metrics.wsMessagesBroadcast += 1;
      }
    }
  }

  wss.on('connection', (ws) => {
    joinRoom(ws, 'all');
    ws.send(JSON.stringify({ type: 'connection:ready', timestamp: new Date().toISOString() }));

    ws.on('message', (raw) => {
      try {
        const msg = JSON.parse(String(raw));
        if (msg.type === 'subscribe' && typeof msg.room === 'string' && msg.room.length <= 80) {
          joinRoom(ws, msg.room);
          ws.send(JSON.stringify({ type: 'subscribed', room: msg.room }));
        } else if (msg.type === 'ping') {
          ws.send(JSON.stringify({ type: 'pong', timestamp: new Date().toISOString() }));
        }
      } catch {
        // Ignore malformed socket frames
      }
    });

    ws.on('close', () => leaveAllRooms(ws));
    ws.on('error', () => leaveAllRooms(ws));
  });

  // --- API Routes ---

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'TRISPA CAFÃ‰ API',
      uptimeSeconds: Math.floor((Date.now() - metrics.startedAt) / 1000),
      integrations: {
        qrSigning: { configured: true, persistentSecret: hasPersistentQrSecret, source: qrSecretInfo.source },
        ownerProvisioning: { configured: Boolean(OWNER_EMAIL) },
        emailOtp: { configured: hasResendEmail, provider: hasResendEmail ? 'resend' : 'firebase-auth-link' },
        razorpay: { configured: hasRazorpay, webhookConfigured: hasRazorpayWebhook },
        firebase: { configured: true },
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

  // Real-time event broadcast endpoint for authenticated client portals
  app.post('/api/events/broadcast', rateLimit(180), (req, res) => {
    const parsed = broadcastSchema.safeParse(req.body);
    if (!parsed.success) {
      metrics.httpErrorsTotal += 1;
      res.status(400).json({ error: 'Invalid event payload' });
      return;
    }
    broadcastToRoom(parsed.data.channel, {
      type: parsed.data.type,
      channel: parsed.data.channel,
      payload: parsed.data.payload,
    });
    res.json({ ok: true });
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
      const { branchId, tableId, tableNumber, qrVersion } = parsed.data;
      const token = signQrPayload(branchId, tableId, tableNumber, qrVersion);
      const baseOrigin =
        parsed.data.origin ||
        process.env.APP_URL ||
        `${req.protocol}://${req.get('host') || 'localhost:3000'}`;
      const qrUrl = `${baseOrigin.replace(/\/$/, '')}/menu?qr=${encodeURIComponent(token)}`;
      const qrDataUrl = await QRCode.toDataURL(qrUrl, {
        width: 512,
        margin: 2,
        color: { dark: '#16382D', light: '#FFFFFF' },
      });
      metrics.qrTokensSigned += 1;
      res.json({ token, qrUrl, qrDataUrl, persistentSecret: hasPersistentQrSecret });
    } catch {
      metrics.httpErrorsTotal += 1;
      res.status(500).json({ error: 'Failed to generate signed QR code' });
    }
  });

  app.post('/api/qr/verify', rateLimit(120), (req, res) => {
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
    res.json({ valid: true, ...decoded });
  });

  // Server-side monetary total verification
  app.post('/api/orders/validate-total', rateLimit(120), (req, res) => {
    const parsed = orderTotalSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid order total calculation input' });
      return;
    }
    const result = calculateOrderTotals(parsed.data);
    res.json(result);
  });

  // Razorpay payment creation (real API only â€” never simulates payment success)
  app.post('/api/payments/create-order', rateLimit(40), async (req, res) => {
    if (!hasRazorpay) {
      res.status(503).json({
        configured: false,
        error:
          'Razorpay credentials are not configured on the server. Set RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in environment secrets, or select Cash / Counter payment.',
      });
      return;
    }
    const parsed = createPaymentSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid payment order request' });
      return;
    }
    try {
      const auth = Buffer.from(`${process.env.RAZORPAY_KEY_ID}:${process.env.RAZORPAY_KEY_SECRET}`).toString('base64');
      const amountPaise = Math.round(parsed.data.amountInRupees * 100);
      const response = await fetch('https://api.razorpay.com/v1/orders', {
        method: 'POST',
        headers: {
          Authorization: `Basic ${auth}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          amount: amountPaise,
          currency: 'INR',
          receipt: parsed.data.receipt,
          notes: parsed.data.notes || {},
        }),
      });
      if (!response.ok) {
        const errText = await response.text();
        console.error('Razorpay create order error:', response.status, errText);
        res.status(502).json({ error: 'Payment gateway rejected order creation.' });
        return;
      }
      const razorpayOrder = await response.json();
      res.json({
        configured: true,
        keyId: process.env.RAZORPAY_KEY_ID,
        order: razorpayOrder,
      });
    } catch (error) {
      console.error('Razorpay network error:', error);
      res.status(502).json({ error: 'Unable to reach Razorpay payment gateway.' });
    }
  });

  // Server-side Razorpay signature verification
  app.post('/api/payments/verify', rateLimit(60), (req, res) => {
    if (!hasRazorpay || !process.env.RAZORPAY_KEY_SECRET) {
      res.status(503).json({
        configured: false,
        error: 'Razorpay secret is not configured. Payment verification requires server credentials.',
      });
      return;
    }
    const parsed = verifyPaymentSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ verified: false, error: 'Missing required payment signature fields.' });
      return;
    }
    const ok = verifyRazorpaySignature(
      parsed.data.razorpay_order_id,
      parsed.data.razorpay_payment_id,
      parsed.data.razorpay_signature,
      process.env.RAZORPAY_KEY_SECRET,
    );
    if (!ok) {
      res.status(400).json({ verified: false, error: 'Invalid payment signature. Order not marked paid.' });
      return;
    }
    verifiedPayments.set(parsed.data.razorpay_payment_id, {
      orderId: parsed.data.razorpay_order_id,
      paymentId: parsed.data.razorpay_payment_id,
      verifiedAt: new Date().toISOString(),
    });
    res.json({ verified: true, paymentId: parsed.data.razorpay_payment_id });
  });

  // Signed Razorpay webhook with duplicate event protection
  app.post('/api/payments/webhook', (req: Request & { rawBody?: string }, res) => {
    if (!hasRazorpayWebhook || !process.env.RAZORPAY_WEBHOOK_SECRET) {
      res.status(503).json({ error: 'Webhook secret not configured.' });
      return;
    }
    const sig = req.headers['x-razorpay-signature'];
    const eventId = req.headers['x-razorpay-event-id'];
    if (typeof sig !== 'string' || !req.rawBody) {
      res.status(400).json({ error: 'Missing webhook signature' });
      return;
    }
    if (!verifyWebhookSignature(req.rawBody, sig, process.env.RAZORPAY_WEBHOOK_SECRET)) {
      res.status(401).json({ error: 'Invalid webhook signature' });
      return;
    }
    if (typeof eventId === 'string' && processedWebhookEvents.has(eventId)) {
      res.json({ status: 'duplicate_ignored' });
      return;
    }
    if (typeof eventId === 'string') {
      processedWebhookEvents.add(eventId);
    }
    const eventType = typeof req.body?.event === 'string' ? req.body.event : 'unknown';
    broadcastToRoom('all', { type: 'payment:webhook', event: eventType });
    res.json({ status: 'ok', event: eventType });
  });

  // Real email OTP dispatch (never exposes or logs OTP values; never fakes success)
  app.post('/api/auth/otp/send', rateLimit(10), async (req, res) => {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 180) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    if (!hasResendEmail || !process.env.RESEND_API_KEY || !process.env.EMAIL_FROM) {
      res.status(503).json({
        configured: false,
        provider: 'firebase-auth-link',
        error:
          'Custom email OTP provider is not configured on the server. Set RESEND_API_KEY and EMAIL_FROM in secrets, or use the Firebase email verification link sent on sign-up.',
      });
      return;
    }
    try {
      const { code } = createOtpChallenge(email);
      const sendRes = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: process.env.EMAIL_FROM,
          to: [email],
          subject: 'Your TRISPA CAFÃ‰ Verification Code',
          text: `Your TRISPA CAFÃ‰ verification code is ${code}. It expires in 5 minutes. Do not share this code with anyone.`,
        }),
      });
      if (!sendRes.ok) {
        otpChallenges.delete(email);
        res.status(502).json({ error: 'Unable to send verification email right now.' });
        return;
      }
      res.json({ ok: true, sent: true, expiresInSeconds: 300 });
    } catch {
      otpChallenges.delete(email);
      res.status(502).json({ error: 'Email delivery service is temporarily unreachable.' });
    }
  });

  app.post('/api/auth/otp/verify', rateLimit(15), (req, res) => {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const code = typeof req.body?.code === 'string' ? req.body.code.trim() : '';
    if (!email || !/^\d{6}$/.test(code)) {
      res.status(400).json({ verified: false, error: 'Enter a valid email and 6-digit code.' });
      return;
    }
    const result = verifyOtpChallenge(email, code);
    if (!result.ok) {
      const msgMap = {
        missing: 'No active verification code found. Please request a new code.',
        expired: 'Verification code has expired. Please request a new code.',
        consumed: 'Verification code has already been used.',
        locked: 'Too many invalid attempts. Please request a new code.',
        invalid: 'Incorrect verification code.',
      } as const;
      res.status(400).json({ verified: false, error: msgMap[result.reason || 'invalid'] });
      return;
    }
    res.json({ verified: true, email });
  });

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
        title: 'TRISPA CAFÃ‰ API',
        version: '1.0.0',
        description: 'Smart multi-branch Indian cafÃ© management backend API with signed QR tokens, Razorpay server verification, Prometheus metrics, and WebSocket broadcasts.',
      },
      paths: {
        '/api/health': { get: { summary: 'System health and integration readiness check' } },
        '/api/metrics': { get: { summary: 'Prometheus text metrics endpoint' } },
        '/api/qr/sign': { post: { summary: 'Generate HMAC-SHA256 signed table QR code image and URL' } },
        '/api/qr/verify': { post: { summary: 'Verify signed table QR token' } },
        '/api/orders/validate-total': { post: { summary: 'Server-side subtotal, discount, loyalty, and tax calculation' } },
        '/api/payments/create-order': { post: { summary: 'Create Razorpay hosted checkout order (requires server keys)' } },
        '/api/payments/verify': { post: { summary: 'Verify Razorpay HMAC-SHA256 payment signature' } },
        '/api/payments/webhook': { post: { summary: 'Idempotent Razorpay signed webhook receiver' } },
        '/api/otp/send': { post: { summary: 'Authentication verification guidance endpoint (handled via Firebase Auth)' } },
        '/api/events/broadcast': { post: { summary: 'Publish real-time event to subscribed WebSocket room' } },
      },
    });
  });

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
    console.log(`TRISPA CAFÃ‰ server running on http://0.0.0.0:${PORT}`);
  });
}

// Avoid auto-starting listener when imported in automated unit tests
if (process.env.TRISPA_TEST_MODE !== '1') {
  startServer().catch((err) => {
    console.error('Failed to start TRISPA CAFÃ‰ server:', err);
    process.exit(1);
  });
}

