import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { collection, doc, limit, onSnapshot, query, where } from 'firebase/firestore';
import { LogOut, Printer, RotateCcw, ArrowLeft } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase.ts';
import { useCafe } from '../context/CafeContext.tsx';
import { updateOrderStatus, updateUserProfile } from '../lib/firestoreService.ts';
import { useRealtimeSocket } from '../hooks/useRealtimeSocket.ts';
import type { CafeOrder, OrderStatus } from '../types/cafe.ts';

const TRACK_STEPS: OrderStatus[] = ['Order Placed', 'Accepted', 'Preparing', 'Ready', 'Served', 'Completed'];

export function AccountPage() {
  const {
    user,
    authReady,
    profile,
    effectiveRole,
    signIn,
    signInEmail,
    registerEmail,
    resetPassword,
    sendVerificationEmail,
    signOutUser,
    refreshProfile,
    addToCart,
    products,
    pushToast,
  } = useCafe();

  const navigate = useNavigate();
  const [orders, setOrders] = useState<CafeOrder[]>([]);
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [saving, setSaving] = useState(false);

  // Email/password auth form state
  const [authMode, setAuthMode] = useState<'login' | 'register' | 'reset'>('login');
  const [authName, setAuthName] = useState('');
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authError, setAuthError] = useState('');
  const [authBusy, setAuthBusy] = useState(false);

  useEffect(() => {
    if (profile) {
      setFullName(profile.fullName);
      setPhone(profile.phone || '');
    }
  }, [profile]);

  useEffect(() => {
    if (!authReady || !user) {
      setOrders([]);
      return;
    }
    const q = query(collection(db, 'orders'), where('customerId', '==', user.uid), limit(50));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs
          .map((d) => d.data() as CafeOrder)
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        setOrders(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'orders'),
    );
    return unsub;
  }, [authReady, user]);

  const handleSaveProfile = async () => {
    if (!user || !fullName.trim()) return;
    setSaving(true);
    try {
      await updateUserProfile(user.uid, { fullName: fullName.trim(), phone: phone.trim() });
      await refreshProfile();
      pushToast('Profile updated.', 'success');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Update failed.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleRequestDeletion = async () => {
    if (!user) return;
    await updateUserProfile(user.uid, { deletionRequested: true });
    await refreshProfile();
    pushToast('Account deletion request recorded for privacy review.', 'info');
  };

  const handleReorder = (order: CafeOrder) => {
    let added = 0;
    for (const item of order.items) {
      const prod = products.find((p) => p.id === item.productId);
      if (prod && prod.available) {
        for (let i = 0; i < item.qty; i++) addToCart(prod);
        added++;
      }
    }
    if (added > 0) navigate('/menu');
  };

  if (!authReady) {
    return <div className="max-w-[900px] mx-auto px-5 py-20 text-sm text-[#6A584E]">Loading account...</div>;
  }

  if (!user) {
    const handleEmailSubmit = async (e: FormEvent) => {
      e.preventDefault();
      setAuthError('');
      setAuthBusy(true);
      try {
        if (authMode === 'login') {
          const res = await signInEmail(authEmail, authPassword);
          if (!res.ok) setAuthError(res.error || 'Sign-in failed.');
        } else if (authMode === 'register') {
          if (!authName.trim()) {
            setAuthError('Please enter your full name.');
            return;
          }
          const res = await registerEmail(authName, authEmail, authPassword);
          if (!res.ok) setAuthError(res.error || 'Registration failed.');
        } else {
          const res = await resetPassword(authEmail);
          if (!res.ok) setAuthError(res.error || 'Password reset failed.');
          else setAuthMode('login');
        }
      } finally {
        setAuthBusy(false);
      }
    };

    return (
      <div className="max-w-[500px] mx-auto px-5 py-16">
        <div className="bg-white border border-[#30221B]/12 p-8">
          <div className="text-center mb-6">
            <p className="text-xs font-medium text-[#C69A55] mb-2">Five Hearts. One Brew.</p>
            <h1 className="font-display text-4xl font-semibold text-[#16382D] mb-2">
              {authMode === 'login' ? 'Sign In' : authMode === 'register' ? 'Create Account' : 'Reset Password'}
            </h1>
            <p className="text-sm text-[#6A584E]">
              Track orders live, redeem loyalty points, and open your assigned portal.
            </p>
          </div>

          <button
            type="button"
            onClick={signIn}
            className="w-full py-3 bg-[#16382D] text-white text-sm font-medium hover:bg-[#0F2820] transition-colors cursor-pointer mb-5"
          >
            Continue with Google
          </button>

          <div className="flex items-center gap-3 mb-5 text-xs text-[#6A584E]">
            <span className="flex-1 h-px bg-[#30221B]/12" />
            <span>or use email</span>
            <span className="flex-1 h-px bg-[#30221B]/12" />
          </div>

          <div className="grid grid-cols-2 gap-1 p-1 bg-[#F7F0E3] mb-4">
            <button
              type="button"
              onClick={() => { setAuthMode('login'); setAuthError(''); }}
              className={`py-1.5 text-xs font-medium cursor-pointer ${authMode === 'login' ? 'bg-white text-[#16382D]' : 'text-[#6A584E]'}`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => { setAuthMode('register'); setAuthError(''); }}
              className={`py-1.5 text-xs font-medium cursor-pointer ${authMode === 'register' ? 'bg-white text-[#16382D]' : 'text-[#6A584E]'}`}
            >
              Register
            </button>
          </div>

          <form onSubmit={handleEmailSubmit} className="space-y-3">
            {authMode === 'register' && (
              <div>
                <label className="block text-xs font-medium text-[#6A584E] mb-1">Full Name</label>
                <input
                  type="text"
                  required
                  value={authName}
                  onChange={(e) => setAuthName(e.target.value)}
                  className="w-full px-3 py-2 bg-[#F7F0E3]/60 border border-[#30221B]/20 text-sm"
                />
              </div>
            )}
            <div>
              <label className="block text-xs font-medium text-[#6A584E] mb-1">Email Address</label>
              <input
                type="email"
                required
                value={authEmail}
                onChange={(e) => setAuthEmail(e.target.value)}
                className="w-full px-3 py-2 bg-[#F7F0E3]/60 border border-[#30221B]/20 text-sm"
              />
            </div>
            {authMode !== 'reset' && (
              <div>
                <label className="block text-xs font-medium text-[#6A584E] mb-1">Password</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={authPassword}
                  onChange={(e) => setAuthPassword(e.target.value)}
                  className="w-full px-3 py-2 bg-[#F7F0E3]/60 border border-[#30221B]/20 text-sm"
                />
              </div>
            )}
            {authError && (
              <p className="text-xs text-[#7A2021] bg-[#FDF2F2] border border-[#7A2021]/20 p-2.5 leading-relaxed">
                {authError}
              </p>
            )}
            <button
              type="submit"
              disabled={authBusy}
              className="w-full py-2.5 border border-[#16382D] text-[#16382D] text-sm font-medium hover:bg-[#EFE5D3] disabled:opacity-50 cursor-pointer"
            >
              {authBusy
                ? 'Please wait...'
                : authMode === 'login'
                  ? 'Sign In with Email'
                  : authMode === 'register'
                    ? 'Create Account'
                    : 'Send Password Reset Link'}
            </button>
          </form>

          {authMode === 'login' && (
            <button
              type="button"
              onClick={() => { setAuthMode('reset'); setAuthError(''); }}
              className="mt-4 w-full text-center text-xs text-[#6A584E] hover:text-[#16382D] underline cursor-pointer"
            >
              Forgot password?
            </button>
          )}
          {authMode === 'reset' && (
            <button
              type="button"
              onClick={() => { setAuthMode('login'); setAuthError(''); }}
              className="mt-4 w-full text-center text-xs text-[#6A584E] hover:text-[#16382D] underline cursor-pointer"
            >
              Back to Sign In
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-[1200px] mx-auto px-5 py-10 space-y-10">
      {!user.emailVerified && (
        <div className="bg-[#FDF8EC] border border-[#C69A55] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-sm">
          <span>Please verify your email address ({user.email}) to unlock all role permissions and protected actions.</span>
          <button
            type="button"
            onClick={sendVerificationEmail}
            className="px-4 py-1.5 bg-[#16382D] text-white text-xs font-medium whitespace-nowrap cursor-pointer"
          >
            Resend Verification Email
          </button>
        </div>
      )}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-[#30221B]/12">
        <div>
          <p className="text-xs font-medium text-[#C69A55] mb-1 capitalize">Role: {effectiveRole}</p>
          <h1 className="font-display text-4xl font-semibold text-[#16382D]">{profile?.fullName || user.displayName}</h1>
          <p className="text-sm text-[#6A584E]">{user.email}</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {effectiveRole !== 'customer' && (
            <Link
              to={effectiveRole === 'owner' ? '/owner' : `/${effectiveRole}`}
              className="px-4 py-2 bg-[#16382D] text-white text-xs font-medium hover:bg-[#0F2820]"
            >
              Open {effectiveRole.charAt(0).toUpperCase() + effectiveRole.slice(1)} Portal
            </Link>
          )}
          <button
            type="button"
            onClick={signOutUser}
            className="inline-flex items-center gap-1.5 px-4 py-2 border border-[#30221B]/25 text-xs font-medium hover:bg-white cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" /> Sign Out
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        <div className="space-y-6">
          <div className="bg-[#16382D] text-[#F7F0E3] p-6">
            <p className="text-xs text-[#DFBC80] mb-1">Loyalty Rewards</p>
            <p className="font-mono text-4xl font-semibold tabular-nums">{profile?.loyaltyPoints ?? 0} pts</p>
            <p className="text-xs text-[#F7F0E3]/75 mt-2">
              Redeem 1 point = ₹1 inside your table bag. Earn 1 point per ₹50 spent.
            </p>
          </div>

          <div className="bg-white border border-[#30221B]/12 p-6 space-y-4">
            <h2 className="font-display text-2xl font-semibold text-[#16382D]">Profile Details</h2>
            <div>
              <label className="block text-xs font-medium text-[#6A584E] mb-1">Full Name</label>
              <input
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full px-3 py-2 bg-[#F7F0E3] border border-[#30221B]/20 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6A584E] mb-1">Mobile Number</label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 98765 43210"
                className="w-full px-3 py-2 bg-[#F7F0E3] border border-[#30221B]/20 text-sm font-mono"
              />
            </div>
            <button
              type="button"
              disabled={saving}
              onClick={handleSaveProfile}
              className="w-full py-2.5 bg-[#16382D] text-white text-xs font-medium hover:bg-[#0F2820] cursor-pointer"
            >
              {saving ? 'Saving...' : 'Save Changes'}
            </button>
            <button
              type="button"
              onClick={handleRequestDeletion}
              className="w-full py-2 text-xs text-[#7A2021] hover:underline cursor-pointer"
            >
              {profile?.deletionRequested ? 'Deletion request submitted' : 'Request Account Deletion'}
            </button>
          </div>
        </div>

        <div className="lg:col-span-2">
          <h2 className="font-display text-2xl font-semibold text-[#16382D] mb-4">Order History & Receipts</h2>
          {orders.length === 0 ? (
            <div className="bg-white border border-[#30221B]/12 p-10 text-center">
              <p className="text-sm text-[#6A584E] mb-4">You haven&apos;t placed an order yet.</p>
              <Link to="/menu" className="inline-block px-5 py-2.5 bg-[#16382D] text-white text-xs font-medium">
                Explore Menu
              </Link>
            </div>
          ) : (
            <div className="space-y-4">
              {orders.map((order) => (
                <div key={order.id} className="bg-white border border-[#30221B]/12 p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#30221B]/10">
                    <div>
                      <span className="font-mono text-sm font-semibold text-[#16382D]">{order.orderNumber}</span>
                      <span className="text-xs text-[#6A584E] ml-2">
                        {order.tableNumber ? `Table ${order.tableNumber}` : 'Takeaway'} · {order.status}
                      </span>
                    </div>
                    <span className="font-mono text-sm font-semibold text-[#16382D] tabular-nums">
                      ₹{order.totalAmount.toFixed(2)}
                    </span>
                  </div>
                  <p className="text-xs text-[#6A584E] mt-3">
                    {order.items.map((i) => `${i.qty}× ${i.name}`).join(', ')}
                  </p>
                  <div className="flex flex-wrap gap-3 mt-4">
                    <Link
                      to={`/track/${order.id}`}
                      className="px-3.5 py-1.5 bg-[#16382D] text-white text-xs font-medium"
                    >
                      Track / Receipt
                    </Link>
                    <button
                      type="button"
                      onClick={() => handleReorder(order)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 border border-[#16382D] text-[#16382D] text-xs font-medium hover:bg-[#EFE5D3] cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" /> Reorder
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export function OrderTrackingPage() {
  const { orderId } = useParams();
  const { user, branches, pushToast } = useCafe();
  const [order, setOrder] = useState<CafeOrder | null>(null);
  const [loading, setLoading] = useState(true);

  useRealtimeSocket(order ? `branch:${order.branchId}` : 'all');

  useEffect(() => {
    if (!orderId || !user) {
      setLoading(false);
      return;
    }
    const unsub = onSnapshot(
      doc(db, 'orders', orderId),
      (snap) => {
        setOrder(snap.exists() ? (snap.data() as CafeOrder) : null);
        setLoading(false);
      },
      () => setLoading(false),
    );
    return unsub;
  }, [orderId, user]);

  if (loading) {
    return <div className="max-w-[800px] mx-auto px-5 py-16 text-sm text-[#6A584E]">Loading live order...</div>;
  }

  if (!order) {
    return (
      <div className="max-w-[700px] mx-auto px-5 py-16 text-center">
        <h1 className="font-display text-3xl text-[#16382D] mb-2">Order not found</h1>
        <p className="text-sm text-[#6A584E] mb-6">Sign in with the account that placed this order to track it live.</p>
        <Link to="/account" className="px-5 py-2.5 bg-[#16382D] text-white text-xs font-medium">Back to Account</Link>
      </div>
    );
  }

  const branch = branches.find((b) => b.id === order.branchId);
  const stepIdx = TRACK_STEPS.indexOf(order.status);

  const handleCancel = async () => {
    if (order.status !== 'Order Placed') return;
    try {
      await updateOrderStatus(order.id, order.branchId, 'Cancelled');
      pushToast('Order cancelled before preparation began.', 'info');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Cancellation failed.', 'error');
    }
  };

  return (
    <div className="max-w-[820px] mx-auto px-5 py-10 space-y-8">
      <div className="flex items-center justify-between no-print">
        <Link to="/account" className="inline-flex items-center gap-1.5 text-sm text-[#16382D] hover:underline">
          <ArrowLeft className="w-4 h-4" /> All Orders
        </Link>
        <div className="flex gap-3">
          {order.status === 'Order Placed' && (
            <button
              type="button"
              onClick={handleCancel}
              className="px-3.5 py-2 border border-[#7A2021] text-[#7A2021] text-xs font-medium cursor-pointer"
            >
              Cancel Order
            </button>
          )}
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#16382D] text-white text-xs font-medium cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" /> Print Receipt
          </button>
        </div>
      </div>

      {/* Live Progress */}
      <div className="bg-white border border-[#30221B]/12 p-7 no-print">
        <p className="text-xs text-[#C69A55] font-medium mb-1">Live Order Status</p>
        <h1 className="font-display text-3xl font-semibold text-[#16382D] mb-1">
          {order.orderNumber} — {order.status}
        </h1>
        <p className="text-xs text-[#6A584E] mb-6">
          {branch?.name} {order.tableNumber ? `· Table ${order.tableNumber}` : '· Takeaway'}
        </p>

        <div className="grid grid-cols-2 sm:grid-cols-6 gap-2">
          {TRACK_STEPS.map((st, idx) => {
            const done = stepIdx >= idx;
            return (
              <div
                key={st}
                className={`p-2.5 text-center border text-[11px] font-medium ${
                  done
                    ? 'bg-[#16382D] text-white border-[#16382D]'
                    : 'bg-[#F7F0E3] text-[#6A584E] border-[#30221B]/12'
                }`}
              >
                {st}
              </div>
            );
          })}
        </div>
      </div>

      {/* Printable Digital Receipt */}
      <div className="bg-white border border-[#30221B]/15 p-8">
        <div className="flex justify-between items-start border-b border-[#30221B]/15 pb-5 mb-5">
          <div>
            <h2 className="font-display text-3xl font-bold text-[#16382D]">TRISPA CAFÉ</h2>
            <p className="text-xs text-[#C69A55]">Five Hearts. One Brew.</p>
            <p className="text-xs text-[#6A584E] mt-2">{branch?.name} — {branch?.address}</p>
            <p className="text-xs text-[#6A584E] font-mono">GSTIN: {branch?.gstNumber || 'Pending Configuration'}</p>
          </div>
          <div className="text-right font-mono text-xs space-y-1">
            <p className="font-semibold text-[#16382D]">{order.invoiceNumber || order.orderNumber}</p>
            <p>{new Date(order.createdAt).toLocaleString()}</p>
            <p className="capitalize">Payment: {order.paymentMethod} ({order.paymentStatus})</p>
          </div>
        </div>

        <table className="w-full text-sm mb-5">
          <thead>
            <tr className="border-b border-[#30221B]/15 text-xs text-[#6A584E] text-left">
              <th className="py-2">Item</th>
              <th className="py-2">Station</th>
              <th className="py-2 text-right">Qty</th>
              <th className="py-2 text-right">Amount</th>
            </tr>
          </thead>
          <tbody className="tabular-nums font-mono">
            {order.items.map((item, idx) => (
              <tr key={`${item.productId}-${idx}`} className="border-b border-[#30221B]/8">
                <td className="py-2.5 font-sans text-[#30221B]">
                  {item.name}
                  {item.variant ? ` (${item.variant})` : ''}
                </td>
                <td className="py-2.5 font-sans text-xs text-[#6A584E]">{item.station}</td>
                <td className="py-2.5 text-right">{item.qty}</td>
                <td className="py-2.5 text-right">₹{(item.unitPrice + (item.addonTotal || 0)) * item.qty}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="ml-auto max-w-xs space-y-1.5 font-mono text-sm tabular-nums">
          <div className="flex justify-between text-[#6A584E]">
            <span>Subtotal</span>
            <span>₹{order.subtotal.toFixed(2)}</span>
          </div>
          {order.discountAmount ? (
            <div className="flex justify-between text-[#16382D]">
              <span>Discounts</span>
              <span>-₹{order.discountAmount.toFixed(2)}</span>
            </div>
          ) : null}
          <div className="flex justify-between text-[#6A584E]">
            <span>Tax (GST)</span>
            <span>₹{order.taxAmount.toFixed(2)}</span>
          </div>
          <div className="flex justify-between font-bold text-base text-[#16382D] pt-2 border-t border-[#30221B]/15">
            <span>Grand Total</span>
            <span>₹{order.totalAmount.toFixed(2)}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
