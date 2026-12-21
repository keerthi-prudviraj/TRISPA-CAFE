import { Copy } from 'lucide-react';
import { useCafe } from '../context/CafeContext.tsx';

export function OffersPage() {
  const { offers, branches, pushToast } = useCafe();

  const copyCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      pushToast(`Copied coupon code ${code}.`, 'success');
    } catch {
      pushToast(`Coupon code: ${code}`, 'info');
    }
  };

  return (
    <div className="max-w-[1200px] mx-auto px-5 py-12">
      <p className="text-xs font-medium text-[#C69A55] mb-1">Seasonal Promotions</p>
      <h1 className="font-display text-4xl sm:text-5xl font-semibold text-[#16382D] mb-3">
        Special Offers & Combos
      </h1>
      <p className="text-sm text-[#6A584E] max-w-xl mb-10">
        Apply any active promotion inside your table bag at checkout. Branch-specific offers are verified automatically against your selected lounge.
      </p>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {offers.map((offer) => {
          const branch = offer.branchId ? branches.find((b) => b.id === offer.branchId) : null;
          return (
            <div key={offer.id} className="bg-white border border-[#30221B]/12 p-6 flex flex-col">
              <p className="text-xs text-[#6A584E] mb-2">
                {branch ? `${branch.name}` : 'All Branches'} · Min order ₹{offer.minOrderAmount}
              </p>
              <h2 className="font-display text-2xl font-semibold text-[#16382D] mb-2">
                {offer.title}
              </h2>
              <p className="text-xs text-[#6A584E] mb-6">
                {offer.discountType === 'percentage' ? `${offer.value}% savings` : `Flat ₹${offer.value} off`}
                {offer.expiresAt ? ` · Valid till ${offer.expiresAt}` : ''}
              </p>
              <div className="mt-auto flex items-center justify-between pt-4 border-t border-[#30221B]/10">
                <span className="font-mono text-sm font-semibold text-[#16382D] tracking-wider">
                  {offer.code}
                </span>
                <button
                  type="button"
                  onClick={() => copyCode(offer.code)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-[#16382D] text-[#16382D] hover:bg-[#EFE5D3] cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                  Copy
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
