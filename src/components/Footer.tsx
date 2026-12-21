import { Link } from 'react-router-dom';
import { useCafe } from '../context/CafeContext.tsx';
import { TrispaLogo } from './TrispaLogo.tsx';
import type { LanguageCode } from '../types/cafe.ts';

export function Footer() {
  const { language, setLanguage, branches } = useCafe();
  const cityLabel = Array.from(new Set(branches.map((b) => b.city).filter(Boolean))).join(' · ') || 'India';

  const langs: { code: LanguageCode; label: string }[] = [
    { code: 'en', label: 'English' },
    { code: 'te', label: 'తెలుగు' },
    { code: 'hi', label: 'हिन्दी' },
  ];

  return (
    <footer className="bg-[#16382D] text-[#F7F0E3] mt-20 no-print">
      <div className="max-w-[1200px] mx-auto px-5 py-14 grid grid-cols-1 md:grid-cols-4 gap-10">
        <div className="md:col-span-1">
          <div className="flex items-center gap-2.5 mb-3">
            <TrispaLogo size={26} light />
            <span className="font-display text-xl font-bold tracking-[0.06em]">TRISPA CAFÉ</span>
          </div>
          <p className="text-sm text-[#DFBC80] mb-4">Five Hearts. One Brew.</p>
          <p className="text-xs text-[#F7F0E3]/70 leading-relaxed max-w-xs">
            Craft Indian teas, South Indian filter coffee, tiffins, chaat, and desserts served across our heritage café lounges.
          </p>
        </div>

        <div>
          <h3 className="font-sans text-xs font-semibold text-[#DFBC80] mb-4">Guest Experience</h3>
          <ul className="space-y-2.5 text-sm text-[#F7F0E3]/80">
            <li><Link to="/menu" className="hover:text-white transition-colors">Complete Menu</Link></li>
            <li><Link to="/offers" className="hover:text-white transition-colors">Special Offers</Link></li>
            <li><Link to="/story" className="hover:text-white transition-colors">Our Story</Link></li>
            <li><Link to="/branches" className="hover:text-white transition-colors">Branch Locator</Link></li>
            <li><Link to="/contact" className="hover:text-white transition-colors">Contact & Feedback</Link></li>
          </ul>
        </div>

        <div>
          <h3 className="font-sans text-xs font-semibold text-[#DFBC80] mb-4">Staff & Management</h3>
          <ul className="space-y-2.5 text-sm text-[#F7F0E3]/80">
            <li><Link to="/owner" className="hover:text-white transition-colors">Owner Portal</Link></li>
            <li><Link to="/admin" className="hover:text-white transition-colors">Branch Admin</Link></li>
            <li><Link to="/kitchen" className="hover:text-white transition-colors">Kitchen Display</Link></li>
            <li><Link to="/waiter" className="hover:text-white transition-colors">Waiter Service</Link></li>
            <li><Link to="/cashier" className="hover:text-white transition-colors">Cashier POS</Link></li>
          </ul>
        </div>

        <div>
          <h3 className="font-sans text-xs font-semibold text-[#DFBC80] mb-4">Language & Policies</h3>
          <div className="flex items-center gap-2 mb-5">
            {langs.map((l) => (
              <button
                key={l.code}
                type="button"
                onClick={() => setLanguage(l.code)}
                className={`px-2.5 py-1 text-xs border transition-colors cursor-pointer ${
                  language === l.code
                    ? 'bg-[#C69A55] text-[#16382D] border-[#C69A55] font-semibold'
                    : 'border-[#F7F0E3]/25 text-[#F7F0E3]/80 hover:border-[#DFBC80]'
                }`}
              >
                {l.label}
              </button>
            ))}
          </div>
          <ul className="space-y-2 text-xs text-[#F7F0E3]/70">
            <li><Link to="/legal/privacy" className="hover:text-white transition-colors">Privacy Policy</Link></li>
            <li><Link to="/legal/terms" className="hover:text-white transition-colors">Terms & Conditions</Link></li>
            <li><Link to="/legal/refund" className="hover:text-white transition-colors">Cancellation & Refund Policy</Link></li>
          </ul>
        </div>
      </div>

      <div className="border-t border-[#F7F0E3]/12">
        <div className="max-w-[1200px] mx-auto px-5 py-5 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-[#F7F0E3]/60">
          <span>© {new Date().getFullYear()} TRISPA CAFÉ. All rights reserved.</span>
          <span>{cityLabel}</span>
        </div>
      </div>
    </footer>
  );
}
