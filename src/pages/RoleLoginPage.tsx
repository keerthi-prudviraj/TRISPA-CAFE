import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, LogOut, RefreshCw, ShieldCheck } from 'lucide-react';
import { useCafe } from '../context/CafeContext.tsx';
import { TrispaLogo } from '../components/TrispaLogo.tsx';
import type { UserRole } from '../types/cafe.ts';

const PORTAL_META: Record<
  UserRole,
  { title: string; subtitle: string; target: string; badge: string }
> = {
  customer: {
    title: 'Customer Sign In',
    subtitle: 'Order at your table, track dishes live, earn loyalty rewards, and download GST receipts.',
    target: '/account',
    badge: 'Guest Portal',
  },
  owner: {
    title: 'Owner Login',
    subtitle: 'Access multi-branch analytics, GST settings, expenses, staff management, and audit logs.',
    target: '/owner',
    badge: 'Executive Access',
  },
  admin: {
    title: 'Branch Admin Login',
    subtitle: 'Manage your assigned branch menu, signed QR tables, inventory, offers, and team shifts.',
    target: '/admin',
    badge: 'Branch Management',
  },
  kitchen: {
    title: 'Kitchen Staff Login',
    subtitle: 'Open live KOT tickets, accept incoming orders, mark preparing, and alert waiters.',
    target: '/kitchen',
    badge: 'Kitchen Display',
  },
  waiter: {
    title: 'Waiter Login',
    subtitle: 'Receive ready-order alerts, resolve table service calls, and update dining table states.',
    target: '/waiter',
    badge: 'Floor Service',
  },
  cashier: {
    title: 'Cashier Login',
    subtitle: 'Run counter POS billing, verify payments, print receipts, and reconcile daily registers.',
    target: '/cashier',
    badge: 'Counter POS',
  },
};

const ALL_LOGIN_ROLES: UserRole[] = ['customer', 'owner', 'admin', 'kitchen', 'waiter', 'cashier'];

export function RoleLoginPage() {
  const { role: paramRole } = useParams();
  const role: UserRole =
    paramRole && ALL_LOGIN_ROLES.includes(paramRole as UserRole)
      ? (paramRole as UserRole)
      : 'customer';
  const meta = PORTAL_META[role];

  const {
    user,
    authReady,
    effectiveRole,
    isOwnerEmailUnverified,
    canAccessPortal,
    signIn,
    signInEmail,
    registerEmail,
    resetPassword,
    sendVerificationEmail,
    reloadUserAuth,
    signOutUser,
    pushToast,
  } = useCafe();

  const navigate = useNavigate();
  const [mode, setMode] = useState<'login' | 'register' | 'reset'>('login');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [checking, setChecking] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // Auto-redirect authorized signed-in users directly to their portal
  useEffect(() => {
    if (!authReady || !user) return;
    if (role === 'customer') {
      navigate('/account', { replace: true });
      return;
    }
    if (canAccessPortal(role)) {
      navigate(meta.target, { replace: true });
    }
  }, [authReady, user, role, canAccessPortal, navigate, meta.target]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setBusy(true);
    try {
      if (mode === 'login') {
        const res = await signInEmail(email, password);
        if (!res.ok) setErrorMsg(res.error || 'Sign-in failed.');
      } else if (mode === 'register') {
        if (!fullName.trim()) {
          setErrorMsg('Please enter your full name.');
          return;
        }
        const res = await registerEmail(fullName, email, password);
        if (!res.ok) setErrorMsg(res.error || 'Registration failed.');
      } else {
        const res = await resetPassword(email);
        if (!res.ok) setErrorMsg(res.error || 'Could not send password reset email.');
        else setMode('login');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleRefreshAccess = async () => {
    setChecking(true);
    try {
      const verified = await reloadUserAuth();
      if (verified) {
        pushToast('Email verification confirmed. Checking portal access...', 'success');
      } else {
        pushToast('Email is not verified yet. Please click the link in your inbox.', 'info');
      }
    } finally {
      setChecking(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F7F0E3] flex flex-col">
      <header className="bg-[#16382D] text-[#F7F0E3] px-5 h-16 flex items-center justify-between">
        <Link to="/" className="flex items-center gap-2.5">
          <TrispaLogo size={26} light />
          <span className="font-display text-lg font-bold tracking-[0.06em]">TRISPA CAFÉ</span>
        </Link>
        <Link to="/" className="inline-flex items-center gap-1.5 text-xs text-[#DFBC80] hover:text-white">
          <ArrowLeft className="w-3.5 h-3.5" /> Storefront
        </Link>
      </header>

      <main className="flex-1 flex items-center justify-center p-5 py-10">
        <div className="w-full max-w-[460px] space-y-5">
          {/* Role Switcher Tabs */}
          <div className="flex flex-wrap justify-center gap-1.5">
            {ALL_LOGIN_ROLES.map((r) => (
              <Link
                key={r}
                to={`/login/${r}`}
                className={`px-3 py-1.5 text-[11px] font-medium capitalize border transition-colors ${
                  r === role
                    ? 'bg-[#16382D] text-[#F7F0E3] border-[#16382D]'
                    : 'bg-white text-[#6A584E] border-[#30221B]/15 hover:text-[#16382D]'
                }`}
              >
                {r}
              </Link>
            ))}
          </div>

          <div className="bg-white border border-[#30221B]/15 p-8">
            <div className="text-center mb-6">
              <p className="inline-flex items-center gap-1.5 text-xs font-medium text-[#C69A55] mb-2">
                <ShieldCheck className="w-3.5 h-3.5" /> {meta.badge}
              </p>
              <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#16382D] mb-2">
                {meta.title}
              </h1>
              <p className="text-xs sm:text-sm text-[#6A584E] leading-relaxed">{meta.subtitle}</p>
            </div>

            {/* Signed-in but unauthorized / unverified state */}
            {authReady && user && role !== 'customer' && !canAccessPortal(role) ? (
              <div className="space-y-4">
                <div className="bg-[#FDF8EC] border border-[#C69A55] p-4 text-xs text-[#30221B] space-y-1.5 leading-relaxed">
                  <p className="font-semibold text-[#16382D]">Signed in as {user.email}</p>
                  <p>Current role: <span className="font-medium capitalize">{effectiveRole}</span></p>
                  {!user.emailVerified ? (
                    <p>
                      {isOwnerEmailUnverified
                        ? 'Your owner email needs to be verified before Owner access unlocks. Click the verification link sent to your inbox, then refresh below.'
                        : 'Please verify your email address first so the server can activate your invited staff role.'}
                    </p>
                  ) : (
                    <p>
                      This verified account does not currently have an active <span className="capitalize font-medium">{role}</span> assignment. Ask the café owner or branch admin to invite <span className="font-mono">{user.email}</span> from Staff Management.
                    </p>
                  )}
                </div>

                {!user.emailVerified && (
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={sendVerificationEmail}
                      className="py-2.5 bg-[#16382D] text-white text-xs font-medium cursor-pointer"
                    >
                      Resend Verification
                    </button>
                    <button
                      type="button"
                      disabled={checking}
                      onClick={handleRefreshAccess}
                      className="inline-flex items-center justify-center gap-1.5 py-2.5 border border-[#16382D] text-[#16382D] text-xs font-medium cursor-pointer"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${checking ? 'animate-spin' : ''}`} />
                      {checking ? 'Checking...' : 'I Verified'}
                    </button>
                  </div>
                )}

                {user.emailVerified && (
                  <button
                    type="button"
                    disabled={checking}
                    onClick={handleRefreshAccess}
                    className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 bg-[#16382D] text-white text-xs font-medium cursor-pointer"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${checking ? 'animate-spin' : ''}`} />
                    Refresh Role Status
                  </button>
                )}

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={signOutUser}
                    className="inline-flex items-center justify-center gap-1.5 py-2.5 border border-[#30221B]/25 text-xs font-medium text-[#30221B] hover:bg-[#F7F0E3] cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" /> Switch Account
                  </button>
                  <Link
                    to={effectiveRole === 'customer' ? '/account' : `/${effectiveRole}`}
                    className="inline-flex items-center justify-center py-2.5 border border-[#30221B]/25 text-xs font-medium text-[#16382D] hover:bg-[#F7F0E3]"
                  >
                    Go to My Portal
                  </Link>
                </div>
              </div>
            ) : (
              <>
                <button
                  type="button"
                  onClick={signIn}
                  className="w-full py-3 bg-[#16382D] text-white text-sm font-medium hover:bg-[#0F2820] transition-colors cursor-pointer mb-5"
                >
                  Continue with Google
                </button>

                <div className="flex items-center gap-3 mb-5 text-xs text-[#6A584E]">
                  <span className="flex-1 h-px bg-[#30221B]/12" />
                  <span>or use email & password</span>
                  <span className="flex-1 h-px bg-[#30221B]/12" />
                </div>

                <div className="grid grid-cols-2 gap-1 p-1 bg-[#F7F0E3] mb-4">
                  <button
                    type="button"
                    onClick={() => { setMode('login'); setErrorMsg(''); }}
                    className={`py-1.5 text-xs font-medium cursor-pointer ${mode === 'login' ? 'bg-white text-[#16382D]' : 'text-[#6A584E]'}`}
                  >
                    Sign In
                  </button>
                  <button
                    type="button"
                    onClick={() => { setMode('register'); setErrorMsg(''); }}
                    className={`py-1.5 text-xs font-medium cursor-pointer ${mode === 'register' ? 'bg-white text-[#16382D]' : 'text-[#6A584E]'}`}
                  >
                    {role === 'customer' ? 'Register' : 'Activate Invite'}
                  </button>
                </div>

                <form onSubmit={handleSubmit} className="space-y-3">
                  {mode === 'register' && (
                    <div>
                      <label className="block text-xs font-medium text-[#6A584E] mb-1">Full Name</label>
                      <input
                        type="text"
                        required
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        className="w-full px-3 py-2 bg-[#F7F0E3]/60 border border-[#30221B]/20 text-sm"
                      />
                    </div>
                  )}
                  <div>
                    <label className="block text-xs font-medium text-[#6A584E] mb-1">Email Address</label>
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="w-full px-3 py-2 bg-[#F7F0E3]/60 border border-[#30221B]/20 text-sm"
                    />
                  </div>
                  {mode !== 'reset' && (
                    <div>
                      <label className="block text-xs font-medium text-[#6A584E] mb-1">Password</label>
                      <input
                        type="password"
                        required
                        minLength={6}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        className="w-full px-3 py-2 bg-[#F7F0E3]/60 border border-[#30221B]/20 text-sm"
                      />
                    </div>
                  )}
                  {errorMsg && (
                    <p className="text-xs text-[#7A2021] bg-[#FDF2F2] border border-[#7A2021]/20 p-2.5 leading-relaxed">
                      {errorMsg}
                    </p>
                  )}
                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full py-2.5 border border-[#16382D] text-[#16382D] text-sm font-medium hover:bg-[#EFE5D3] disabled:opacity-50 cursor-pointer"
                  >
                    {busy
                      ? 'Please wait...'
                      : mode === 'login'
                        ? 'Sign In'
                        : mode === 'register'
                          ? role === 'customer'
                            ? 'Create Customer Account'
                            : 'Create & Verify Account'
                          : 'Send Reset Link'}
                  </button>
                </form>

                {mode === 'login' && (
                  <button
                    type="button"
                    onClick={() => { setMode('reset'); setErrorMsg(''); }}
                    className="mt-4 w-full text-center text-xs text-[#6A584E] hover:text-[#16382D] underline cursor-pointer"
                  >
                    Forgot password?
                  </button>
                )}
                {mode === 'reset' && (
                  <button
                    type="button"
                    onClick={() => { setMode('login'); setErrorMsg(''); }}
                    className="mt-4 w-full text-center text-xs text-[#6A584E] hover:text-[#16382D] underline cursor-pointer"
                  >
                    Back to Sign In
                  </button>
                )}
                {role !== 'customer' && (
                  <p className="mt-5 text-[11px] text-[#6A584E] text-center leading-relaxed">
                    Staff roles are never self-assigned. Sign in only with an email invited by the café owner or branch administrator.
                  </p>
                )}
              </>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
