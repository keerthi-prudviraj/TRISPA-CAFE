import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Search, QrCode, X, BellRing } from 'lucide-react';
import { useCafe } from '../context/CafeContext.tsx';
import { SafeImage } from '../components/SystemUi.tsx';
import { createServiceRequest } from '../lib/firestoreService.ts';
import type { Product, ServiceRequest } from '../types/cafe.ts';

export function MenuPage() {
  const {
    products,
    categories,
    branches,
    selectedBranch,
    setSelectedBranchId,
    activeQrTable,
    setActiveQrTable,
    addToCart,
    language,
    user,
    signIn,
    pushToast,
    t,
  } = useCafe();

  const [searchParams] = useSearchParams();
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>(searchParams.get('category') || 'all');
  const [vegOnly, setVegOnly] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [customNote, setCustomNote] = useState('');
  const [selectedSize, setSelectedSize] = useState<'Regular' | 'Large'>('Regular');
  const [qrStatus, setQrStatus] = useState<string>('');
  const [manualTable, setManualTable] = useState('');

  // Verify signed QR token if scanned via /menu?qr=<token>
  useEffect(() => {
    const qrToken = searchParams.get('qr');
    if (!qrToken) return;
    let cancelled = false;
    fetch('/api/qr/verify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: qrToken }),
    })
      .then((res) => res.json())
      .then((data) => {
        if (cancelled) return;
        if (data.valid) {
          setSelectedBranchId(data.branchId);
          setActiveQrTable({
            branchId: data.branchId,
            tableId: data.tableId,
            tableNumber: data.tableNumber,
            qrVersion: data.qrVersion,
          });
          setQrStatus(`Verified Table ${data.tableNumber} via signed QR code.`);
          pushToast(`Checked in to Table ${data.tableNumber}.`, 'success');
        } else {
          setQrStatus(data.error || 'This QR code could not be verified.');
        }
      })
      .catch(() => {
        if (!cancelled) setQrStatus('Unable to verify table QR right now.');
      });
    return () => {
      cancelled = true;
    };
  }, [searchParams, setActiveQrTable, setSelectedBranchId, pushToast]);

  const getLocalizedName = (item: { name: string; nameTe?: string; nameHi?: string }) => {
    if (language === 'te' && item.nameTe) return item.nameTe;
    if (language === 'hi' && item.nameHi) return item.nameHi;
    return item.name;
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (categoryFilter !== 'all' && p.categoryId !== categoryFilter) return false;
      if (vegOnly && !p.isVeg) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        (p.description || '').toLowerCase().includes(q) ||
        p.station.toLowerCase().includes(q) ||
        (p.nameTe || '').includes(q) ||
        (p.nameHi || '').includes(q)
      );
    });
  }, [products, categoryFilter, vegOnly, search]);

  const handleServiceCall = async (type: ServiceRequest['type']) => {
    if (!user) {
      pushToast('Please sign in to send a table service request.', 'info');
      await signIn();
      return;
    }
    const tbl = activeQrTable?.tableNumber || manualTable.trim() || '01';
    try {
      await createServiceRequest({
        id: `sr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        branchId: selectedBranch.id,
        tableNumber: tbl,
        type,
        status: 'open',
        createdBy: user.uid,
        createdAt: new Date().toISOString(),
      });
      pushToast(`Requested ${type} for Table ${tbl}. Our staff is on the way.`, 'success');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Could not send request.', 'error');
    }
  };

  const handleManualCheckIn = () => {
    const num = manualTable.trim();
    if (!num) return;
    setActiveQrTable({
      branchId: selectedBranch.id,
      tableId: `${selectedBranch.id}-t${num.padStart(2, '0')}`,
      tableNumber: num.padStart(2, '0'),
      qrVersion: 1,
    });
    setQrStatus(`Checked in manually to Table ${num.padStart(2, '0')} (${selectedBranch.name}).`);
    pushToast(`Table ${num.padStart(2, '0')} linked to your session.`, 'success');
  };

  return (
    <div className="max-w-[1200px] mx-auto px-5 py-10">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 pb-8 border-b border-[#30221B]/12">
        <div>
          <p className="text-xs font-medium text-[#C69A55] mb-1">
            {selectedBranch.name} · {selectedBranch.city}
          </p>
          <h1 className="font-display text-4xl sm:text-5xl font-semibold text-[#16382D]">
            Complete Café Menu
          </h1>
          <p className="text-sm text-[#6A584E] mt-2">
            {products.length} handcrafted dishes routed across seven live kitchen stations.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <select
            value={selectedBranch.id}
            onChange={(e) => setSelectedBranchId(e.target.value)}
            aria-label="Choose branch"
            className="px-3 py-2 bg-white border border-[#30221B]/20 text-sm text-[#30221B]"
          >
            {branches.map((b) => (
              <option key={b.id} value={b.id}>{b.name}</option>
            ))}
          </select>
        </div>
      </div>

      {/* Active QR Table Banner & Service Requests */}
      <div className="mt-6 bg-white border border-[#30221B]/12 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <QrCode className="w-5 h-5 text-[#16382D] shrink-0" />
          <div className="text-sm">
            {activeQrTable ? (
              <span className="font-medium text-[#16382D]">
                Table {activeQrTable.tableNumber} Active · {selectedBranch.name}
              </span>
            ) : (
              <span className="text-[#6A584E]">
                {qrStatus || 'Seated at a table? Enter your table number or scan the table QR code.'}
              </span>
            )}
          </div>
        </div>

        {activeQrTable ? (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-[#6A584E] mr-1 flex items-center gap-1">
              <BellRing className="w-3.5 h-3.5" /> Table service:
            </span>
            {(['water', 'tissue', 'assistance', 'bill'] as const).map((type) => (
              <button
                key={type}
                type="button"
                onClick={() => handleServiceCall(type)}
                className="px-3 py-1.5 text-xs font-medium border border-[#16382D]/25 text-[#16382D] hover:bg-[#EFE5D3] capitalize cursor-pointer whitespace-nowrap"
              >
                {type}
              </button>
            ))}
          </div>
        ) : (
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={manualTable}
              onChange={(e) => setManualTable(e.target.value)}
              placeholder="Table # (e.g. 01)"
              className="w-36 px-3 py-1.5 bg-[#F7F0E3] border border-[#30221B]/20 text-sm font-mono"
            />
            <button
              type="button"
              onClick={handleManualCheckIn}
              className="px-3.5 py-1.5 bg-[#16382D] text-white text-xs font-medium hover:bg-[#0F2820] cursor-pointer whitespace-nowrap"
            >
              Check In
            </button>
          </div>
        )}
      </div>

      {/* Filters & Search */}
      <div className="mt-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-[#6A584E] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t('searchPlaceholder')}
            className="w-full pl-9 pr-4 py-2.5 bg-white border border-[#30221B]/20 text-sm focus:outline-none focus:border-[#16382D]"
          />
        </div>
        <button
          type="button"
          onClick={() => setVegOnly((v) => !v)}
          className={`px-4 py-2 text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap self-start md:self-auto ${
            vegOnly ? 'bg-[#16382D] text-white border-[#16382D]' : 'bg-white text-[#30221B] border-[#30221B]/20'
          }`}
        >
          {t('vegOnly')}
        </button>
      </div>

      <div className="mt-5 flex items-center gap-2 overflow-x-auto pb-2">
        <button
          type="button"
          onClick={() => setCategoryFilter('all')}
          className={`px-3.5 py-2 text-xs font-medium whitespace-nowrap shrink-0 border transition-colors cursor-pointer ${
            categoryFilter === 'all'
              ? 'bg-[#16382D] text-white border-[#16382D]'
              : 'bg-white text-[#30221B] border-[#30221B]/15 hover:border-[#C69A55]'
          }`}
        >
          {t('all')} ({products.length})
        </button>
        {categories.map((cat) => (
          <button
            key={cat.id}
            type="button"
            onClick={() => setCategoryFilter(cat.id)}
            className={`px-3.5 py-2 text-xs font-medium whitespace-nowrap shrink-0 border transition-colors cursor-pointer ${
              categoryFilter === cat.id
                ? 'bg-[#16382D] text-white border-[#16382D]'
                : 'bg-white text-[#30221B] border-[#30221B]/15 hover:border-[#C69A55]'
            }`}
          >
            {getLocalizedName(cat)}
          </button>
        ))}
      </div>

      {/* Product Grid */}
      {filtered.length === 0 ? (
        <div className="py-20 text-center bg-white border border-[#30221B]/10 mt-6">
          <p className="font-display text-2xl text-[#16382D] mb-2">No dishes matched your filter</p>
          <p className="text-sm text-[#6A584E]">Try clearing your search term or switching category.</p>
        </div>
      ) : (
        <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {filtered.map((item) => {
            const finalPrice = item.discountPercent
              ? Math.round(item.price * (1 - item.discountPercent / 100))
              : item.price;
            return (
              <article key={item.id} className="bg-white border border-[#30221B]/10 flex flex-col">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedProduct(item);
                    setCustomNote('');
                    setSelectedSize('Regular');
                  }}
                  className="aspect-[4/3] overflow-hidden bg-[#EFE5D3] text-left cursor-pointer"
                >
                  <SafeImage
                    src={item.image}
                    alt={item.name}
                    className="w-full h-full object-cover hover:scale-[1.03] transition-transform duration-300"
                  />
                </button>
                <div className="p-5 flex-1 flex flex-col">
                  <p className="text-xs text-[#6A584E] mb-1">
                    {item.station} · {item.prepTimeMins} min
                    {item.discountPercent ? ` · ${item.discountPercent}% off` : ''}
                  </p>
                  <h2 className="font-display text-2xl font-semibold text-[#16382D] leading-tight">
                    {getLocalizedName(item)}
                  </h2>
                  <p className="text-sm text-[#6A584E] mt-1.5 line-clamp-2 flex-1">
                    {item.description}
                  </p>
                  {item.allergens && item.allergens.length > 0 && (
                    <p className="text-[11px] text-[#6A584E]/80 mt-2">
                      Allergens: {item.allergens.join(', ')}
                    </p>
                  )}
                  <div className="flex items-center justify-between mt-4 pt-3.5 border-t border-[#30221B]/8">
                    <div className="font-mono tabular-nums flex items-baseline gap-2">
                      <span className="text-base font-semibold text-[#16382D]">₹{finalPrice}</span>
                      {item.discountPercent ? (
                        <span className="text-xs text-[#6A584E] line-through">₹{item.price}</span>
                      ) : null}
                    </div>
                    <button
                      type="button"
                      disabled={!item.available}
                      onClick={() => addToCart(item)}
                      className="px-4 py-2 bg-[#16382D] text-white text-xs font-medium hover:bg-[#0F2820] disabled:opacity-40 cursor-pointer"
                    >
                      {item.available ? t('add') : 'Out of Stock'}
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Product Detail / Customization Modal */}
      {selectedProduct && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0F2820]/60" role="dialog" aria-modal="true">
          <div className="bg-[#F7F0E3] border border-[#30221B]/20 max-w-2xl w-full grid grid-cols-1 md:grid-cols-2 overflow-hidden">
            <div className="aspect-[4/3] md:aspect-auto bg-[#EFE5D3]">
              <SafeImage src={selectedProduct.image} alt={selectedProduct.name} className="w-full h-full object-cover" />
            </div>
            <div className="p-6 flex flex-col">
              <div className="flex items-start justify-between gap-2 mb-3">
                <div>
                  <p className="text-xs text-[#C69A55] font-medium">{selectedProduct.station} · HSN {selectedProduct.hsnCode || '2106'}</p>
                  <h2 className="font-display text-3xl font-semibold text-[#16382D] leading-tight">
                    {getLocalizedName(selectedProduct)}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedProduct(null)}
                  className="p-1 text-[#30221B] cursor-pointer"
                  aria-label="Close product detail"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <p className="text-sm text-[#6A584E] leading-relaxed mb-4">{selectedProduct.description}</p>
              <p className="text-xs text-[#6A584E] mb-4">
                Prep time: {selectedProduct.prepTimeMins} mins · {selectedProduct.isVeg ? 'Pure Vegetarian' : 'Non-Veg'}
                {selectedProduct.allergens?.length ? ` · Contains: ${selectedProduct.allergens.join(', ')}` : ''}
              </p>

              <div className="mb-4">
                <label className="block text-xs font-medium text-[#6A584E] mb-1.5">Portion Size</label>
                <div className="grid grid-cols-2 gap-2">
                  {(['Regular', 'Large'] as const).map((sz) => (
                    <button
                      key={sz}
                      type="button"
                      onClick={() => setSelectedSize(sz)}
                      className={`py-2 text-xs font-medium border cursor-pointer ${
                        selectedSize === sz
                          ? 'bg-[#16382D] text-white border-[#16382D]'
                          : 'bg-white text-[#30221B] border-[#30221B]/20'
                      }`}
                    >
                      {sz} {sz === 'Large' ? '(+₹30)' : ''}
                    </button>
                  ))}
                </div>
              </div>

              <div className="mb-5">
                <label className="block text-xs font-medium text-[#6A584E] mb-1.5">Kitchen Note</label>
                <input
                  type="text"
                  value={customNote}
                  onChange={(e) => setCustomNote(e.target.value)}
                  placeholder="Less sugar, extra chutney, spicy..."
                  className="w-full px-3 py-2 bg-white border border-[#30221B]/20 text-sm"
                />
              </div>

              <button
                type="button"
                disabled={!selectedProduct.available}
                onClick={() => {
                  addToCart(
                    selectedProduct,
                    { label: selectedSize, priceDelta: selectedSize === 'Large' ? 30 : 0 },
                    [],
                    customNote,
                  );
                  setSelectedProduct(null);
                }}
                className="mt-auto w-full py-3 bg-[#16382D] text-white text-sm font-medium hover:bg-[#0F2820] disabled:opacity-40 cursor-pointer tabular-nums"
              >
                {selectedProduct.available
                  ? `Add to Bag · ₹${selectedProduct.price + (selectedSize === 'Large' ? 30 : 0)}`
                  : 'Currently Unavailable'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
