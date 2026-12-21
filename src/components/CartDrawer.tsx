import { useState } from 'react';
import { X, Minus, Plus, Trash2, AlertCircle } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useCafe } from '../context/CafeContext.tsx';
import { createOrder, updateUserProfile } from '../lib/firestoreService.ts';
import type { CafeOrder, OrderItem, PaymentMethod } from '../types/cafe.ts';

export function CartDrawer() {
  const {
    cart,
    cartOpen,
    setCartOpen,
    updateCartQty,
    clearCart,
    cartSubtotal,
    selectedBranch,
    branches,
    setSelectedBranchId,
    activeQrTable,
    offers,
    user,
    profile,
    signIn,
    refreshProfile,
    pushToast,
  } = useCafe();

  const navigate = useNavigate();
  const [orderType, setOrderType] = useState<'dine_in' | 'takeaway'>('dine_in');
  const [tableInput, setTableInput] = useState('');
  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<{ code: string; discount: number } | null>(null);
  const [redeemPoints, setRedeemPoints] = useState(0);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  if (!cartOpen) return null;

  const effectiveTable = activeQrTable?.tableNumber || tableInput.trim();
  const loyaltyMax = Math.min(profile?.loyaltyPoints || 0, Math.floor(cartSubtotal * 0.25));
  const safeRedeem = Math.max(0, Math.min(redeemPoints, loyaltyMax));
  const discountAmount = Math.min(cartSubtotal, (appliedCoupon?.discount || 0) + safeRedeem);
  const taxable = Math.max(0, cartSubtotal - discountAmount);
  const taxRate = selectedBranch?.taxRatePercent ?? 5;
  const taxAmount = Math.round(taxable * (taxRate / 100) * 100) / 100;
  const totalAmount = Math.round((taxable + taxAmount) * 100) / 100;

  const applyCoupon = () => {
    setErrorMsg('');
    const code = couponInput.trim().toUpperCase();
    const offer = offers.find(
      (o) => o.active && o.code.toUpperCase() === code && (!o.branchId || o.branchId === selectedBranch.id),
    );
    if (!offer) {
      setErrorMsg('Coupon code is invalid or unavailable at this branch.');
      return;
    }
    if (cartSubtotal < offer.minOrderAmount) {
      setErrorMsg(`Minimum order amount for ${offer.code} is ₹${offer.minOrderAmount}.`);
      return;
    }
    const discount =
      offer.discountType === 'percentage'
        ? Math.round((cartSubtotal * offer.value) / 100)
        : Math.min(cartSubtotal, offer.value);
    setAppliedCoupon({ code: offer.code, discount });
    pushToast(`Applied ${offer.code} (-₹${discount}).`, 'success');
  };

  const handleCheckout = async () => {
    setErrorMsg('');
    if (cart.length === 0) return;

    if (!user) {
      pushToast('Please sign in to place and track your order.', 'info');
      await signIn();
      return;
    }

    if (orderType === 'dine_in' && !effectiveTable) {
      setErrorMsg('Please enter your table number or scan your table QR code.');
      return;
    }

    setSubmitting(true);
    try {
      // Server-side monetary total verification
      const calcRes = await fetch('/api/orders/validate-total', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          items: cart.map((c) => ({
            productId: c.product.id,
            unitPrice: Math.round(c.product.price * (c.product.discountPercent ? 1 - c.product.discountPercent / 100 : 1)),
            qty: c.qty,
            addonTotal: c.addons.reduce((a, b) => a + b.price, 0),
          })),
          taxRatePercent: taxRate,
          discountAmount: appliedCoupon?.discount || 0,
          loyaltyPointsRedeemed: safeRedeem,
        }),
      });
      if (!calcRes.ok) throw new Error('Unable to verify order total on server.');
      const verifiedTotals = (await calcRes.json()) as {
        subtotal: number;
        discountAmount: number;
        taxAmount: number;
        totalAmount: number;
      };

      // If Razorpay selected, check real gateway configuration — never fake payment success
      let paymentRef = '';
      if (paymentMethod === 'razorpay') {
        const payRes = await fetch('/api/payments/create-order', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            amountInRupees: verifiedTotals.totalAmount,
            receipt: `TRISPA-${Date.now().toString().slice(-8)}`,
          }),
        });
        const payData = await payRes.json();
        if (!payRes.ok) {
          setErrorMsg(
            payData.error ||
              'Online Razorpay checkout requires server API credentials. Choose Cash at Counter to send your order now.',
          );
          setSubmitting(false);
          return;
        }
        paymentRef = payData.order?.id || '';
      }

      const now = new Date().toISOString();
      const shortCode = `${Date.now().toString().slice(-5)}${Math.floor(10 + Math.random() * 89)}`;
      const id = `ord-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const orderItems: OrderItem[] = cart.map((c) => ({
        productId: c.product.id,
        name: c.product.name,
        station: c.product.station,
        qty: c.qty,
        unitPrice: Math.round(c.product.price * (c.product.discountPercent ? 1 - c.product.discountPercent / 100 : 1)),
        ...(c.variant ? { variant: c.variant.label } : {}),
        ...(c.addons.length ? { addons: c.addons.map((a) => a.label), addonTotal: c.addons.reduce((s, a) => s + a.price, 0) } : {}),
        ...(c.instructions ? { instructions: c.instructions } : {}),
        itemStatus: 'Queued',
        prepCost: c.product.prepCost,
      }));

      const newOrder: CafeOrder = {
        id,
        orderNumber: `TC-${shortCode}`,
        invoiceNumber: `INV-${new Date().getFullYear()}-${shortCode}`,
        branchId: selectedBranch.id,
        ...(activeQrTable?.tableId ? { tableId: activeQrTable.tableId } : {}),
        ...(orderType === 'dine_in' && effectiveTable ? { tableNumber: effectiveTable } : {}),
        orderType,
        customerId: user.uid,
        customerName: profile?.fullName || user.displayName || 'Guest',
        status: paymentMethod === 'razorpay' ? 'Pending Payment' : 'Order Placed',
        paymentMethod,
        paymentStatus: 'pending',
        ...(paymentRef ? { paymentRef } : {}),
        subtotal: verifiedTotals.subtotal,
        discountAmount: verifiedTotals.discountAmount,
        taxAmount: verifiedTotals.taxAmount,
        totalAmount: verifiedTotals.totalAmount,
        ...(appliedCoupon ? { couponCode: appliedCoupon.code } : {}),
        loyaltyRedeemed: safeRedeem,
        ...(notes.trim() ? { notes: notes.trim() } : {}),
        idempotencyKey: `idem-${id}`,
        items: orderItems,
        createdAt: now,
        updatedAt: now,
      };

      await createOrder(newOrder);

      // Update loyalty balance (earn 1 pt per ₹50 spent minus redeemed)
      if (profile) {
        const earned = Math.floor(verifiedTotals.totalAmount / 50);
        const nextPts = Math.max(0, profile.loyaltyPoints - safeRedeem + earned);
        await updateUserProfile(user.uid, { loyaltyPoints: nextPts }).catch(() => {});
        await refreshProfile();
      }

      clearCart();
      setAppliedCoupon(null);
      setRedeemPoints(0);
      setNotes('');
      setCartOpen(false);
      pushToast(`Order ${newOrder.orderNumber} sent to the kitchen.`, 'success');
      navigate(`/track/${newOrder.id}`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to place order right now.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end no-print" role="dialog" aria-modal="true" aria-label="Shopping Bag">
      <button
        type="button"
        className="flex-1 bg-[#0F2820]/50 cursor-pointer"
        aria-label="Close bag overlay"
        onClick={() => setCartOpen(false)}
      />
      <aside className="w-full max-w-md bg-[#F7F0E3] h-full flex flex-col border-l border-[#30221B]/15">
        <div className="px-6 py-4 flex items-center justify-between border-b border-[#30221B]/12 bg-white">
          <div>
            <h2 className="font-display text-2xl font-semibold text-[#16382D]">Your Table Bag</h2>
            <p className="text-xs text-[#6A584E]">
              {selectedBranch.name}
              {effectiveTable ? ` · Table ${effectiveTable}` : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setCartOpen(false)}
            className="p-2 text-[#30221B] hover:text-[#16382D] cursor-pointer"
            aria-label="Close bag"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
          {cart.length === 0 ? (
            <div className="py-16 text-center">
              <p className="font-display text-xl text-[#16382D] mb-2">Nothing poured yet</p>
              <p className="text-sm text-[#6A584E] mb-6">Explore our teas, tiffins, chaat, and desserts to build your order.</p>
              <button
                type="button"
                onClick={() => {
                  setCartOpen(false);
                  navigate('/menu');
                }}
                className="px-5 py-2.5 bg-[#16382D] text-white text-sm font-medium cursor-pointer"
              >
                Browse Menu
              </button>
            </div>
          ) : (
            <>
              <div className="space-y-4">
                {cart.map((item) => {
                  const unit =
                    Math.round(
                      item.product.price * (item.product.discountPercent ? 1 - item.product.discountPercent / 100 : 1),
                    ) +
                    (item.variant?.priceDelta || 0) +
                    item.addons.reduce((a, b) => a + b.price, 0);
                  return (
                    <div key={item.key} className="flex gap-3 pb-4 border-b border-[#30221B]/10">
                      <div className="flex-1 min-w-0">
                        <h3 className="text-sm font-semibold text-[#30221B]">{item.product.name}</h3>
                        <p className="text-xs text-[#6A584E] mt-0.5">
                          {item.product.station}
                          {item.variant ? ` · ${item.variant.label}` : ''}
                        </p>
                        {item.instructions && (
                          <p className="text-xs text-[#16382D] mt-1">Note: {item.instructions}</p>
                        )}
                        <p className="text-sm font-mono tabular-nums text-[#30221B] mt-1.5">₹{unit * item.qty}</p>
                      </div>
                      <div className="flex items-center gap-2 self-center">
                        <button
                          type="button"
                          onClick={() => updateCartQty(item.key, item.qty - 1)}
                          aria-label="Decrease quantity"
                          className="w-8 h-8 border border-[#30221B]/20 bg-white flex items-center justify-center hover:bg-[#EFE5D3] cursor-pointer"
                        >
                          {item.qty === 1 ? <Trash2 className="w-3.5 h-3.5" /> : <Minus className="w-3.5 h-3.5" />}
                        </button>
                        <span className="w-6 text-center text-sm font-mono tabular-nums">{item.qty}</span>
                        <button
                          type="button"
                          onClick={() => updateCartQty(item.key, item.qty + 1)}
                          aria-label="Increase quantity"
                          className="w-8 h-8 border border-[#30221B]/20 bg-white flex items-center justify-center hover:bg-[#EFE5D3] cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Order options */}
              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-[#6A584E] mb-1.5">Branch</label>
                  <select
                    value={selectedBranch.id}
                    onChange={(e) => setSelectedBranchId(e.target.value)}
                    disabled={Boolean(activeQrTable)}
                    className="w-full px-3 py-2 bg-white border border-[#30221B]/20 text-sm"
                  >
                    {branches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name} ({b.city})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setOrderType('dine_in')}
                    className={`py-2 text-xs font-medium border cursor-pointer ${
                      orderType === 'dine_in'
                        ? 'bg-[#16382D] text-white border-[#16382D]'
                        : 'bg-white text-[#30221B] border-[#30221B]/20'
                    }`}
                  >
                    Dine-In Table
                  </button>
                  <button
                    type="button"
                    onClick={() => setOrderType('takeaway')}
                    className={`py-2 text-xs font-medium border cursor-pointer ${
                      orderType === 'takeaway'
                        ? 'bg-[#16382D] text-white border-[#16382D]'
                        : 'bg-white text-[#30221B] border-[#30221B]/20'
                    }`}
                  >
                    Takeaway Pickup
                  </button>
                </div>

                {orderType === 'dine_in' && (
                  <div>
                    <label className="block text-xs font-medium text-[#6A584E] mb-1.5">Table Number</label>
                    <input
                      type="text"
                      value={effectiveTable}
                      readOnly={Boolean(activeQrTable)}
                      onChange={(e) => setTableInput(e.target.value)}
                      placeholder="e.g. 01"
                      className="w-full px-3 py-2 bg-white border border-[#30221B]/20 text-sm font-mono"
                    />
                  </div>
                )}

                <div>
                  <label className="block text-xs font-medium text-[#6A584E] mb-1.5">Coupon Code</label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={couponInput}
                      onChange={(e) => setCouponInput(e.target.value)}
                      placeholder="TRISPA10"
                      className="flex-1 px-3 py-2 bg-white border border-[#30221B]/20 text-sm uppercase font-mono"
                    />
                    <button
                      type="button"
                      onClick={applyCoupon}
                      className="px-4 py-2 bg-white border border-[#16382D] text-[#16382D] text-xs font-medium hover:bg-[#EFE5D3] cursor-pointer"
                    >
                      Apply
                    </button>
                  </div>
                </div>

                {loyaltyMax > 0 && (
                  <div className="flex items-center justify-between text-xs bg-white border border-[#30221B]/12 p-3">
                    <span>Redeem Loyalty ({profile?.loyaltyPoints} pts available)</span>
                    <button
                      type="button"
                      onClick={() => setRedeemPoints(safeRedeem > 0 ? 0 : loyaltyMax)}
                      className="font-medium text-[#16382D] underline cursor-pointer"
                    >
                      {safeRedeem > 0 ? `Remove (-₹${safeRedeem})` : `Use ₹${loyaltyMax}`}
                    </button>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-medium text-[#6A584E] mb-1.5">Cooking Instructions</label>
                  <textarea
                    rows={2}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Less sugar in chai, extra crisp dosa..."
                    className="w-full px-3 py-2 bg-white border border-[#30221B]/20 text-sm resize-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#6A584E] mb-1.5">Payment Method</label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setPaymentMethod('cash')}
                      className={`py-2 px-3 text-xs font-medium border text-left cursor-pointer ${
                        paymentMethod === 'cash'
                          ? 'bg-[#16382D] text-white border-[#16382D]'
                          : 'bg-white text-[#30221B] border-[#30221B]/20'
                      }`}
                    >
                      Cash / UPI at Counter
                    </button>
                    <button
                      type="button"
                      onClick={() => setPaymentMethod('razorpay')}
                      className={`py-2 px-3 text-xs font-medium border text-left cursor-pointer ${
                        paymentMethod === 'razorpay'
                          ? 'bg-[#16382D] text-white border-[#16382D]'
                          : 'bg-white text-[#30221B] border-[#30221B]/20'
                      }`}
                    >
                      Online (Razorpay)
                    </button>
                  </div>
                </div>
              </div>
            </>
          )}
        </div>

        {cart.length > 0 && (
          <div className="px-6 py-4 bg-white border-t border-[#30221B]/12 space-y-3">
            {errorMsg && (
              <div className="flex items-start gap-2 text-xs text-[#7A2021] bg-[#FDF2F2] border border-[#7A2021]/20 p-2.5">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
            )}
            <div className="space-y-1 text-sm tabular-nums font-mono">
              <div className="flex justify-between text-[#6A584E]">
                <span>Subtotal</span>
                <span>₹{cartSubtotal.toFixed(2)}</span>
              </div>
              {discountAmount > 0 && (
                <div className="flex justify-between text-[#16382D]">
                  <span>Discount & Loyalty</span>
                  <span>-₹{discountAmount.toFixed(2)}</span>
                </div>
              )}
              <div className="flex justify-between text-[#6A584E]">
                <span>GST ({taxRate}%)</span>
                <span>₹{taxAmount.toFixed(2)}</span>
              </div>
              <div className="flex justify-between font-semibold text-base text-[#16382D] pt-2 border-t border-[#30221B]/10">
                <span>Total</span>
                <span>₹{totalAmount.toFixed(2)}</span>
              </div>
            </div>
            <button
              type="button"
              disabled={submitting}
              onClick={handleCheckout}
              className="w-full py-3 bg-[#16382D] text-white text-sm font-medium tracking-wide hover:bg-[#0F2820] disabled:opacity-60 transition-colors cursor-pointer"
            >
              {submitting ? 'Confirming with server...' : user ? `Place Order · ₹${totalAmount.toFixed(2)}` : 'Sign In & Place Order'}
            </button>
          </div>
        )}
      </aside>
    </div>
  );
}
