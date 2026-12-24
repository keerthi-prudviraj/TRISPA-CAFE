import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { test } from 'node:test';

process.env.TRISPA_TEST_MODE = '1';
process.env.QR_SIGNING_SECRET = 'test-qr-signing-secret-minimum-32-chars-ok';

const {
  signQrPayload,
  verifyQrToken,
  verifyRazorpaySignature,
  verifyWebhookSignature,
  loadOrCreateQrSecret,
  calculateOrderTotals,
  hashPassword,
  verifyPassword,
  createOtpChallenge,
  verifyOtpChallenge,
  signSessionToken,
  verifySessionToken,
  checkRolePermission,
} = await import('../server.ts');

test('QR token signing & verification succeeds for valid tokens', () => {
  const token = signQrPayload('hyd-jubilee', 'hyd-jubilee-t01', '01', 2);
  const decoded = verifyQrToken(token);
  assert.ok(decoded);
  assert.equal(decoded.branchId, 'hyd-jubilee');
  assert.equal(decoded.tableId, 'hyd-jubilee-t01');
  assert.equal(decoded.tableNumber, '01');
  assert.equal(decoded.qrVersion, 2);
});

test('QR token verification rejects tampered payload or signature', () => {
  const token = signQrPayload('hyd-jubilee', 'hyd-jubilee-t01', '01', 1);
  const [payload, sig] = token.split('.');
  assert.equal(verifyQrToken(`${payload}x.${sig}`), null);
  assert.equal(verifyQrToken(`${payload}.${sig?.slice(0, -1)}Z`), null);
  assert.equal(verifyQrToken('invalid-token'), null);
});

test('Razorpay HMAC-SHA256 signature verification enforces exact match', () => {
  const secret = 'rzp_test_secret_12345';
  const orderId = 'order_ABC123';
  const paymentId = 'pay_XYZ987';
  const validSig = crypto.createHmac('sha256', secret).update(`${orderId}|${paymentId}`).digest('hex');
  assert.equal(verifyRazorpaySignature(orderId, paymentId, validSig, secret), true);
  assert.equal(verifyRazorpaySignature(orderId, paymentId, validSig.replace(/^./, '0'), secret), false);
});

test('Razorpay webhook HMAC verification rejects modified bodies', () => {
  const secret = 'whsec_test_99999';
  const body = JSON.stringify({ event: 'payment.captured', payload: { payment: { entity: { id: 'pay_1' } } } });
  const sig = crypto.createHmac('sha256', secret).update(body).digest('hex');
  assert.equal(verifyWebhookSignature(body, sig, secret), true);
  assert.equal(verifyWebhookSignature(`${body} `, sig, secret), false);
});

test('loadOrCreateQrSecret prefers env override and persists generated key file', () => {
  const original = process.env.QR_SIGNING_SECRET;
  try {
    const envResult = loadOrCreateQrSecret();
    assert.equal(envResult.source, 'env');
    assert.equal(envResult.secret, original);

    delete process.env.QR_SIGNING_SECRET;
    const first = loadOrCreateQrSecret();
    const second = loadOrCreateQrSecret();
    assert.equal(first.source, 'file');
    assert.equal(second.source, 'file');
    assert.ok(first.secret.length >= 32);
    assert.equal(first.secret, second.secret);
  } finally {
    process.env.QR_SIGNING_SECRET = original;
  }
});

test('calculateOrderTotals applies loyalty cap, discount clamping, and GST accurately', () => {
  const res = calculateOrderTotals({
    items: [
      { unitPrice: 120, qty: 2, addonTotal: 20 }, // 280
      { unitPrice: 60, qty: 1 }, // 60 -> subtotal 340
    ],
    taxRatePercent: 5,
    discountAmount: 40,
    loyaltyPointsRedeemed: 500, // capped at 50% of 340 = 170
  });
  assert.equal(res.subtotal, 340);
  assert.equal(res.discountAmount, 210); // 40 + 170
  assert.equal(res.taxable, 130);
  assert.equal(res.taxAmount, 6.5);
  assert.equal(res.totalAmount, 136.5);

  const clamped = calculateOrderTotals({
    items: [{ unitPrice: 100, qty: 1 }],
    taxRatePercent: 5,
    discountAmount: 150,
    loyaltyPointsRedeemed: 50,
  });
  assert.equal(clamped.discountAmount, 100);
  assert.equal(clamped.taxable, 0);
  assert.equal(clamped.taxAmount, 0);
  assert.equal(clamped.totalAmount, 0);
});

test('hashPassword and verifyPassword use unique scrypt salts and reject mismatches', () => {
  const h1 = hashPassword('Trispa@2026');
  const h2 = hashPassword('Trispa@2026');
  assert.notEqual(h1, h2);
  assert.ok(h1.startsWith('scrypt$'));
  assert.equal(verifyPassword('Trispa@2026', h1), true);
  assert.equal(verifyPassword('Trispa@2026', h2), true);
  assert.equal(verifyPassword('WrongPass!1', h1), false);
  assert.equal(verifyPassword('Trispa@2026', 'plain-text-hash'), false);
  assert.equal(verifyPassword('Trispa@2026', 'scrypt$bad$'), false);
});

test('createOtpChallenge and verifyOtpChallenge enforce single-use, expiry, and 5-attempt lockout', () => {
  const baseNow = 1_700_000_000_000;
  const { code } = createOtpChallenge('Owner@Trispa.in', baseNow);
  assert.match(code, /^\d{6}$/);

  // Wrong attempt rejected
  const wrong = verifyOtpChallenge('owner@trispa.in', '000000' === code ? '111111' : '000000', baseNow + 1000);
  assert.deepEqual(wrong, { ok: false, reason: 'invalid' });

  // Valid code succeeds once, then cannot be reused
  assert.deepEqual(verifyOtpChallenge('owner@trispa.in', code, baseNow + 2000), { ok: true });
  assert.deepEqual(verifyOtpChallenge('owner@trispa.in', code, baseNow + 3000), { ok: false, reason: 'missing' });

  // Expired OTP rejected
  const exp = createOtpChallenge('exp@trispa.in', baseNow);
  assert.deepEqual(verifyOtpChallenge('exp@trispa.in', exp.code, baseNow + 5 * 60_000 + 1), {
    ok: false,
    reason: 'expired',
  });

  // Lockout after 5 failed attempts
  const lock = createOtpChallenge('lock@trispa.in', baseNow);
  const badCode = lock.code === '999999' ? '888888' : '999999';
  for (let i = 0; i < 5; i += 1) {
    assert.deepEqual(verifyOtpChallenge('lock@trispa.in', badCode, baseNow + 1000 + i), {
      ok: false,
      reason: 'invalid',
    });
  }
  assert.deepEqual(verifyOtpChallenge('lock@trispa.in', lock.code, baseNow + 2000), {
    ok: false,
    reason: 'locked',
  });
});

test('signSessionToken and verifySessionToken reject expired and tampered tokens', () => {
  const nowSec = 1_700_000_000;
  const token = signSessionToken(
    { uid: 'uid_staff_1', email: 'chef@trispa.in', role: 'kitchen', branchId: 'hyd-jubilee' },
    3600,
    nowSec,
  );
  const decoded = verifySessionToken(token, nowSec + 100);
  assert.ok(decoded);
  assert.equal(decoded.uid, 'uid_staff_1');
  assert.equal(decoded.role, 'kitchen');
  assert.equal(decoded.branchId, 'hyd-jubilee');

  // Expired
  assert.equal(verifySessionToken(token, nowSec + 3600), null);

  // Tampered payload or signature
  const [body, sig] = token.split('.');
  const forgedBody = Buffer.from(
    JSON.stringify({ ...decoded, role: 'owner' }),
    'utf8',
  ).toString('base64url');
  assert.equal(verifySessionToken(`${forgedBody}.${sig}`, nowSec + 100), null);
  assert.equal(verifySessionToken(`${body}.${sig?.slice(0, -1)}X`, nowSec + 100), null);
  assert.equal(verifySessionToken('malformed', nowSec + 100), null);
});

test('checkRolePermission enforces role restrictions and branch isolation', () => {
  // Owner can access all branches
  assert.equal(checkRolePermission('owner', ['owner', 'admin'], undefined, 'hyd-jubilee'), true);
  assert.equal(checkRolePermission('owner', ['owner', 'admin'], 'hyd-jubilee', 'blr-indiranagar'), true);

  // Branch admin restricted to own branch
  assert.equal(checkRolePermission('admin', ['owner', 'admin'], 'hyd-jubilee', 'hyd-jubilee'), true);
  assert.equal(checkRolePermission('admin', ['owner', 'admin'], 'hyd-jubilee', 'blr-indiranagar'), false);

  // Kitchen/Waiter/Cashier restricted to allowed role & own branch
  assert.equal(checkRolePermission('kitchen', ['kitchen'], 'hyd-jubilee', 'hyd-jubilee'), true);
  assert.equal(checkRolePermission('kitchen', ['kitchen'], 'hyd-jubilee', 'blr-indiranagar'), false);
  assert.equal(checkRolePermission('waiter', ['waiter'], 'hyd-jubilee', 'hyd-jubilee'), true);
  assert.equal(checkRolePermission('cashier', ['cashier'], 'hyd-jubilee', 'hyd-jubilee'), true);
  assert.equal(checkRolePermission('waiter', ['kitchen'], 'hyd-jubilee', 'hyd-jubilee'), false);

  // Customer denied all staff portals
  assert.equal(checkRolePermission('customer', ['owner']), false);
  assert.equal(checkRolePermission('customer', ['admin'], 'hyd-jubilee', 'hyd-jubilee'), false);
  assert.equal(checkRolePermission('customer', ['kitchen']), false);
  assert.equal(checkRolePermission('customer', ['waiter']), false);
  assert.equal(checkRolePermission('customer', ['cashier']), false);
});


test('catalog pricing rejects invalid input and computes approved variants', async () => {
  const { trustedUnitPrice } = await import('../server.ts');
  assert.equal(trustedUnitPrice(100, 10, 'Large'), 120);
  assert.equal(trustedUnitPrice(100, 10, 'Regular', true), 100);
  assert.throws(() => trustedUnitPrice(-1, 0));
  assert.throws(() => trustedUnitPrice(100, 99));
  assert.throws(() => trustedUnitPrice(100, 0, 'Unknown'));
});

test('order transition restrictions prevent unauthorized settlement and cancellation', async () => {
  const { orderTransitionAllowed, checkRolePermission } = await import('../server.ts');
  assert.equal(orderTransitionAllowed('customer', 'Order Placed', 'Completed', true), false);
  assert.equal(orderTransitionAllowed('customer', 'Order Placed', 'Cancelled', false), false);
  assert.equal(orderTransitionAllowed('customer', 'Order Placed', 'Cancelled', true), true);
  assert.equal(orderTransitionAllowed('kitchen', 'Preparing', 'Completed', false), false);
  assert.equal(orderTransitionAllowed('kitchen', 'Preparing', 'Ready', false), true);
  assert.equal(orderTransitionAllowed('cashier', 'Served', 'Completed', false), true);
  assert.equal(checkRolePermission('cashier', ['cashier'], undefined, 'branch-a'), false);
});
