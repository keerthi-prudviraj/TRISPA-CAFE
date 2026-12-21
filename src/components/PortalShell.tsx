import React from 'react';
import { Link } from 'react-router-dom';
import { Lock, ArrowLeft, LogOut, RefreshCw } from 'lucide-react';
import { useCafe } from '../context/CafeContext.tsx';
import { TrispaLogo } from './TrispaLogo.tsx';
import type { UserRole } from '../types/cafe.ts';

interface PortalShellProps {
  portal: Exclude<UserRole, 'customer'>;
  title: string;
  subtitle: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
}

export function PortalShell({ portal, title, subtitle, actions, children }: PortalShellProps) {
  const {
    user,
    authReady,
    canAccessPortal,
    isOwner,
    isOwnerEmailUnverified,
    effectiveRole,
    sendVerificationEmail,
    reloadUserAuth,
    signOutUser,
    branches,
    selectedBranchId,
    setSelectedBranchId,
  } = useCafe();

  if (!authReady) {
    return <div className="min-h-screen bg-[#F7F0E3] p-10 text-sm text-[#6A584E]">Verifying portal access...</div>;
  }

  if (!user || !canAccessPortal(portal)) {
    return (
      <div className="min-h-screen bg-[#F7F0E3] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-[#30221B]/15 p-8 text-center">
          <Lock className="w-8 h-8 text-[#16382D] mx-auto mb-4 stroke-[1.5]" />
          <h1 className="font-display text-3xl font-semibold text-[#16382D] mb-2">{title}</h1>
          <p className="text-sm text-[#6A584E] leading-relaxed mb-5">
            {!user
              ? `Sign in with an authorized ${portal} account to open this operations portal.`
              : !user.emailVerified
                ? isOwnerEmailUnverified
                  ? `Your owner email (${user.email}) is not verified yet. Click the verification link in your inbox, then tap "Refresh Access" below.`
                  : `Please verify your email (${user.email}) so any invited staff role can activate.`
                : `Your signed-in account (${user.email}) has the "${effectiveRole}" role and cannot open the ${portal} portal. Switch accounts or ask the café owner to invite your email.`}
          </p>
          <div className="flex flex-col gap-2.5">
            {!user ? (
              <Link
                to={`/login/${portal}`}
                className="w-full py-2.5 bg-[#16382D] text-white text-sm font-medium hover:bg-[#0F2820]"
              >
                Open {portal.charAt(0).toUpperCase() + portal.slice(1)} Login
              </Link>
            ) : (
              <>
                {!user.emailVerified && (
                  <button
                    type="button"
                    onClick={sendVerificationEmail}
                    className="w-full py-2.5 bg-[#16382D] text-white text-sm font-medium hover:bg-[#0F2820] cursor-pointer"
                  >
                    Resend Verification Email
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void reloadUserAuth()}
                  className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 border border-[#16382D] text-[#16382D] text-sm font-medium hover:bg-[#EFE5D3] cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" /> Refresh Access
                </button>
                <button
                  type="button"
                  onClick={signOutUser}
                  className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 border border-[#30221B]/25 text-sm text-[#30221B] hover:bg-[#F7F0E3] cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" /> Switch Account (Sign Out)
                </button>
              </>
            )}
            <Link
              to="/"
              className="w-full py-2.5 text-xs text-[#6A584E] hover:text-[#16382D] underline"
            >
              Return to Storefront
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const portalLinks: { id: Exclude<UserRole, 'customer'>; label: string; to: string }[] = [
    { id: 'owner', label: 'Owner', to: '/owner' },
    { id: 'admin', label: 'Admin', to: '/admin' },
    { id: 'kitchen', label: 'Kitchen', to: '/kitchen' },
    { id: 'waiter', label: 'Waiter', to: '/waiter' },
    { id: 'cashier', label: 'Cashier', to: '/cashier' },
  ].filter((item) => canAccessPortal(item.id as Exclude<UserRole, 'customer'>)) as {
    id: Exclude<UserRole, 'customer'>;
    label: string;
    to: string;
  }[];

  return (
    <div className="min-h-screen bg-[#F7F0E3] flex flex-col">
      <header className="bg-[#16382D] text-[#F7F0E3] border-b border-[#0F2820] no-print">
        <div className="max-w-[1440px] mx-auto px-5 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            <Link to="/" className="flex items-center gap-2 whitespace-nowrap shrink-0">
              <TrispaLogo size={24} light />
              <span className="font-display text-lg font-bold tracking-[0.06em]">TRISPA CAFÉ</span>
            </Link>
            <span className="hidden sm:inline text-[#F7F0E3]/30">|</span>
            <nav className="hidden md:flex items-center gap-1" aria-label="Operations Portals">
              {portalLinks.map((pl) => (
                <Link
                  key={pl.id}
                  to={pl.to}
                  className={`px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                    pl.id === portal
                      ? 'bg-[#C69A55] text-[#0F2820] font-semibold'
                      : 'text-[#F7F0E3]/80 hover:text-white hover:bg-white/10'
                  }`}
                >
                  {pl.label}
                </Link>
              ))}
            </nav>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {isOwner && (
              <select
                value={selectedBranchId}
                onChange={(e) => setSelectedBranchId(e.target.value)}
                aria-label="Filter operations branch"
                className="px-2.5 py-1.5 bg-[#0F2820] border border-[#F7F0E3]/20 text-xs text-[#F7F0E3]"
              >
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            )}
            <span className="hidden lg:inline text-[11px] text-[#F7F0E3]/70 capitalize">
              {effectiveRole} · {user.email}
            </span>
            <button
              type="button"
              onClick={signOutUser}
              className="inline-flex items-center gap-1 text-xs text-[#F7F0E3]/85 hover:text-white whitespace-nowrap cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" /> Switch
            </button>
            <Link
              to="/"
              className="inline-flex items-center gap-1 text-xs text-[#DFBC80] hover:text-white whitespace-nowrap"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Storefront
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-[1440px] w-full mx-auto px-5 py-7">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 mb-6 border-b border-[#30221B]/12 no-print">
          <div>
            <p className="text-xs font-medium text-[#C69A55] mb-1 capitalize">{portal} Operations</p>
            <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#16382D]">{title}</h1>
            <p className="text-sm text-[#6A584E] mt-1">{subtitle}</p>
          </div>
          {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
        </div>
        {children}
      </main>
    </div>
  );
}
