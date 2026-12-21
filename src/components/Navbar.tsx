import { Link, useLocation } from 'react-router-dom';
import { Menu, X } from 'lucide-react';
import { useState } from 'react';
import { useCafe } from '../context/CafeContext.tsx';
import { TrispaLogo } from './TrispaLogo.tsx';

export function Navbar() {
  const { cartCount, setCartOpen, t } = useCafe();
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();

  const navItems = [
    { to: '/menu', label: t('navMenu') },
    { to: '/offers', label: t('navOffers') },
    { to: '/story', label: t('navStory') },
    { to: '/branches', label: t('navBranches') },
    { to: '/account', label: t('navAccount') },
  ];

  return (
    <header className="sticky top-0 z-40 bg-[#F7F0E3]/95 backdrop-blur-sm border-b border-[#30221B]/12 no-print">
      <div className="max-w-[1200px] mx-auto px-5 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Single-line brand wordmark */}
        <Link
          to="/"
          className="flex items-center gap-2.5 text-[#16382D] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#C69A55]"
        >
          <TrispaLogo size={26} />
          <span className="font-display text-xl font-bold tracking-[0.06em]">TRISPA CAFÉ</span>
        </Link>

        {/* Zone 2: 5 clean single-line navigation links */}
        <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#30221B]/80" aria-label="Primary">
          {navItems.map((item) => {
            const active = location.pathname === item.to;
            return (
              <Link
                key={item.to}
                to={item.to}
                className={`whitespace-nowrap shrink-0 py-1 border-b transition-colors ${
                  active
                    ? 'text-[#16382D] border-[#C69A55]'
                    : 'border-transparent hover:text-[#16382D] hover:border-[#30221B]/25'
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        {/* Zone 3: 1 primary action */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => setCartOpen(true)}
            className="px-4 py-2 bg-[#16382D] text-white text-xs font-medium tracking-wide hover:bg-[#0F2820] transition-colors whitespace-nowrap shrink-0 cursor-pointer tabular-nums"
          >
            {cartCount > 0 ? `${t('cart')} (${cartCount})` : t('cart')}
          </button>
          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            className="md:hidden p-2 text-[#16382D] cursor-pointer"
            aria-label="Toggle navigation menu"
            aria-expanded={mobileOpen}
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <nav className="md:hidden border-t border-[#30221B]/10 bg-[#F7F0E3] px-5 py-3 flex flex-col gap-1" aria-label="Mobile">
          {navItems.map((item) => (
            <Link
              key={item.to}
              to={item.to}
              onClick={() => setMobileOpen(false)}
              className="py-2.5 text-sm font-medium text-[#30221B] border-b border-[#30221B]/8 last:border-b-0"
            >
              {item.label}
            </Link>
          ))}
        </nav>
      )}
    </header>
  );
}
