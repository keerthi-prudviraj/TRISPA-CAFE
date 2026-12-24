import { useEffect, useMemo, useState } from 'react';
import { collection, limit, onSnapshot, query, where } from 'firebase/firestore';
import { Search, Printer, Plus, Minus } from 'lucide-react';
import { db } from '../lib/firebase.ts';
import { useCafe } from '../context/CafeContext.tsx';
import { PortalShell } from '../components/PortalShell.tsx';
import { createOrder, fetchCashRegisters, saveCashRegister, updateOrderStatus, updateTableStatus } from '../lib/firestoreService.ts';
import type { CafeOrder, CashRegister, OrderItem, PaymentMethod, Product } from '../types/cafe.ts';

export function CashierPortal() {
  const { selectedBranch, products, user, authReady, canAccessPortal, isOwner, staffRole, pushToast } = useCafe();
  const branchId = isOwner ? selectedBranch.id : staffRole?.branchId || selectedBranch.id;

  const [orders, setOrders] = useState<CafeOrder[]>([]);
  const [search, setSearch] = useState('');
  const [ticket, setTicket] = useState<{ product: Product; qty: number }[]>([]);
  const [tableNumber, setTableNumber] = useState('');
  const [discountPercent, setDiscountPercent] = useState(0);
  const [registers, setRegisters] = useState<CashRegister[]>([]);
  const [openingCash, setOpeningCash] = useState('5000');
  const [closingCash, setClosingCash] = useState('');

  const hasCashierAccess = Boolean(authReady && user && canAccessPortal('cashier'));

  useEffect(() => {
    if (!hasCashierAccess) {
      setOrders([]);
      setRegisters([]);
      return;
    }
    const q = query(collection(db, 'orders'), where('branchId', '==', branchId), limit(80));
    const unsub = onSnapshot(
      q,
      (snap) => {
        setOrders(
          snap.docs
            .map((d) => d.data() as CafeOrder)
            .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
        );
      },
      () => {},
    );
    void fetchCashRegisters(branchId).then(setRegisters).catch(() => {});
    return unsub;
  }, [branchId, hasCashierAccess]);

  const activeRegister = registers.find((r) => r.status === 'open');
  const pendingBills = orders.filter((o) => o.paymentStatus === 'pending' && o.status !== 'Cancelled');

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => p.available && (!q || p.name.toLowerCase().includes(q) || p.station.toLowerCase().includes(q)));
  }, [products, search]);

  const ticketSubtotal = ticket.reduce((s, row) => s + row.product.price * row.qty, 0);
  const ticketDiscount = Math.round((ticketSubtotal * Math.min(50, Math.max(0, discountPercent))) / 100);
  const ticketTax = Math.round(((ticketSubtotal - ticketDiscount) * selectedBranch.taxRatePercent) / 100 * 100) / 100;
  const ticketTotal = Math.round((ticketSubtotal - ticketDiscount + ticketTax) * 100) / 100;

  const addTicketItem = (product: Product) => {
    setTicket((prev) => {
      const idx = prev.findIndex((i) => i.product.id === product.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = { ...next[idx], qty: next[idx].qty + 1 };
        return next;
      }
      return [...prev, { product, qty: 1 }];
    });
  };

  const handleCreatePosOrder = async (method: PaymentMethod) => {
    if (!user || ticket.length === 0) return;
    const now = new Date().toISOString();
    const shortCode = `${Date.now().toString().slice(-5)}${Math.floor(10 + Math.random() * 89)}`;
    const id = `pos-${Date.now()}`;
    const items: OrderItem[] = ticket.map((t) => ({
      productId: t.product.id,
      name: t.product.name,
      station: t.product.station,
      qty: t.qty,
      unitPrice: t.product.price,
      itemStatus: 'Queued',
      prepCost: t.product.prepCost,
    }));
    const order: CafeOrder = {
      id,
      orderNumber: `POS-${shortCode}`,
      invoiceNumber: `INV-${new Date().getFullYear()}-${shortCode}`,
      branchId,
      ...(tableNumber.trim() ? { tableNumber: tableNumber.trim() } : {}),
      orderType: tableNumber.trim() ? 'dine_in' : 'counter',
      customerId: user.uid,
      customerName: tableNumber.trim() ? `Table ${tableNumber.trim()}` : 'Walk-in Guest',
      status: 'Order Placed',
      paymentMethod: method,
      paymentStatus: 'paid',
      paymentRef: `${method.toUpperCase()}-${shortCode}`,
      subtotal: ticketSubtotal,
      discountAmount: ticketDiscount,
      taxAmount: ticketTax,
      totalAmount: ticketTotal,
      items,
      createdAt: now,
      updatedAt: now,
    };
    try {
      const created = await createOrder(order, Math.min(50, Math.max(0, discountPercent)));
      setTicket([]);
      setDiscountPercent(0);
      setTableNumber('');
      pushToast(`Created paid order ${created.orderNumber} (₹${created.totalAmount.toFixed(2)}).`, 'success');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'POS order failed.', 'error');
    }
  };

  const handleSettleBill = async (order: CafeOrder, method: PaymentMethod) => {
    try {
      await updateOrderStatus(order.id, order.branchId, 'Completed', {
        paymentStatus: 'paid',
        paymentMethod: method,
        paymentRef: `${method.toUpperCase()}-${Date.now().toString().slice(-6)}`,
      });
      if (order.tableId) {
        await updateTableStatus(order.tableId, 'Available').catch(() => {});
      }
      pushToast(`Settled ${order.orderNumber} via ${method}.`, 'success');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Settlement failed.', 'error');
    }
  };

  const handleOpenRegister = async () => {
    if (!user) return;
    const reg: CashRegister = {
      id: `reg-${Date.now()}`,
      branchId,
      cashierUid: user.uid,
      openingBalance: Number(openingCash) || 0,
      status: 'open',
      openedAt: new Date().toISOString(),
    };
    await saveCashRegister(reg);
    setRegisters((prev) => [reg, ...prev]);
    pushToast('Cash register opened for shift.', 'success');
  };

  const handleCloseRegister = async () => {
    if (!activeRegister) return;
    const closed: CashRegister = {
      ...activeRegister,
      closingBalance: Number(closingCash) || 0,
      status: 'closed',
      closedAt: new Date().toISOString(),
    };
    await saveCashRegister(closed);
    setRegisters((prev) => prev.map((r) => (r.id === closed.id ? closed : r)));
    pushToast('Cash register closed and reconciled.', 'success');
  };

  const todayPaidTotal = orders
    .filter((o) => o.paymentStatus === 'paid')
    .reduce((sum, o) => sum + o.totalAmount, 0);

  return (
    <PortalShell
      portal="cashier"
      title="Cashier Point of Sale"
      subtitle={`Counter ordering, table settlement, receipts, and register reconciliation for ${selectedBranch.name}.`}
      actions={
        <span className="font-mono text-xs bg-white border border-[#30221B]/15 px-3 py-2 tabular-nums">
          Collected: ₹{todayPaidTotal.toFixed(2)}
        </span>
      }
    >
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6 mb-10">
        {/* Left: POS Product Picker */}
        <div className="xl:col-span-2 bg-white border border-[#30221B]/12 p-5">
          <div className="relative mb-4">
            <Search className="w-4 h-4 text-[#6A584E] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search items for counter order..."
              className="w-full pl-9 pr-4 py-2 bg-[#F7F0E3] border border-[#30221B]/20 text-sm"
            />
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 max-h-[440px] overflow-y-auto">
            {filteredProducts.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => addTicketItem(p)}
                className="p-3 text-left border border-[#30221B]/12 hover:border-[#16382D] hover:bg-[#F7F0E3]/60 transition-colors cursor-pointer"
              >
                <p className="text-sm font-medium text-[#30221B] truncate">{p.name}</p>
                <p className="text-xs text-[#6A584E] mt-1 font-mono tabular-nums">₹{p.price}</p>
              </button>
            ))}
          </div>
        </div>

        {/* Right: Active Ticket */}
        <div className="bg-white border border-[#30221B]/15 p-5 flex flex-col">
          <h2 className="font-display text-2xl font-semibold text-[#16382D] mb-3">Counter Ticket</h2>
          <div className="grid grid-cols-2 gap-2 mb-3">
            <input
              type="text"
              value={tableNumber}
              onChange={(e) => setTableNumber(e.target.value)}
              placeholder="Table # (optional)"
              className="px-3 py-1.5 bg-[#F7F0E3] border border-[#30221B]/20 text-xs font-mono"
            />
            <input
              type="number"
              min={0}
              max={50}
              value={discountPercent}
              onChange={(e) => setDiscountPercent(Number(e.target.value))}
              placeholder="Discount %"
              className="px-3 py-1.5 bg-[#F7F0E3] border border-[#30221B]/20 text-xs font-mono"
            />
          </div>
          <div className="flex-1 space-y-2 overflow-y-auto max-h-[230px] border-y border-[#30221B]/10 py-3 my-2">
            {ticket.length === 0 ? (
              <p className="text-xs text-[#6A584E] text-center py-8">Tap items to build a bill.</p>
            ) : (
              ticket.map((row) => (
                <div key={row.product.id} className="flex items-center justify-between text-sm gap-2">
                  <span className="truncate flex-1">{row.product.name}</span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        setTicket((prev) =>
                          prev
                            .map((i) => (i.product.id === row.product.id ? { ...i, qty: i.qty - 1 } : i))
                            .filter((i) => i.qty > 0),
                        )
                      }
                      className="w-6 h-6 border border-[#30221B]/20 flex items-center justify-center cursor-pointer"
                    >
                      <Minus className="w-3 h-3" />
                    </button>
                    <span className="w-5 text-center font-mono text-xs">{row.qty}</span>
                    <button
                      type="button"
                      onClick={() => addTicketItem(row.product)}
                      className="w-6 h-6 border border-[#30221B]/20 flex items-center justify-center cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                    </button>
                  </div>
                  <span className="font-mono text-xs w-14 text-right tabular-nums">₹{row.product.price * row.qty}</span>
                </div>
              ))
            )}
          </div>
          <div className="space-y-1 font-mono text-xs tabular-nums mb-4">
            <div className="flex justify-between"><span>Subtotal</span><span>₹{ticketSubtotal.toFixed(2)}</span></div>
            {ticketDiscount > 0 && <div className="flex justify-between text-[#16382D]"><span>Discount</span><span>-₹{ticketDiscount.toFixed(2)}</span></div>}
            <div className="flex justify-between"><span>GST ({selectedBranch.taxRatePercent}%)</span><span>₹{ticketTax.toFixed(2)}</span></div>
            <div className="flex justify-between text-base font-bold text-[#16382D] pt-1 border-t border-[#30221B]/10"><span>Total</span><span>₹{ticketTotal.toFixed(2)}</span></div>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              disabled={ticket.length === 0}
              onClick={() => handleCreatePosOrder('cash')}
              className="py-2.5 bg-[#16382D] text-white text-xs font-medium disabled:opacity-40 cursor-pointer"
            >
              Cash
            </button>
            <button
              type="button"
              disabled={ticket.length === 0}
              onClick={() => handleCreatePosOrder('upi_counter')}
              className="py-2.5 bg-[#C69A55] text-[#0F2820] text-xs font-semibold disabled:opacity-40 cursor-pointer"
            >
              UPI
            </button>
            <button
              type="button"
              disabled={ticket.length === 0}
              onClick={() => handleCreatePosOrder('card_counter')}
              className="py-2.5 border border-[#16382D] text-[#16382D] text-xs font-medium disabled:opacity-40 cursor-pointer"
            >
              Card
            </button>
          </div>
        </div>
      </div>

      {/* Pending Table Settlements & Shift Register */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white border border-[#30221B]/12 p-6">
          <h2 className="font-display text-2xl font-semibold text-[#16382D] mb-4">
            Unsettled Orders ({pendingBills.length})
          </h2>
          {pendingBills.length === 0 ? (
            <p className="text-sm text-[#6A584E]">No open bills awaiting payment settlement.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-[#30221B]/15 text-xs text-[#6A584E] text-left">
                    <th className="py-2">Order</th>
                    <th className="py-2">Table</th>
                    <th className="py-2">Status</th>
                    <th className="py-2 text-right">Amount</th>
                    <th className="py-2 text-right">Settle</th>
                  </tr>
                </thead>
                <tbody className="font-mono tabular-nums">
                  {pendingBills.map((o) => (
                    <tr key={o.id} className="border-b border-[#30221B]/8">
                      <td className="py-2.5 font-semibold text-[#16382D]">{o.orderNumber}</td>
                      <td className="py-2.5 font-sans text-xs">{o.tableNumber || 'Takeaway'}</td>
                      <td className="py-2.5 font-sans text-xs">{o.status}</td>
                      <td className="py-2.5 text-right">₹{o.totalAmount.toFixed(2)}</td>
                      <td className="py-2.5 text-right space-x-1.5 whitespace-nowrap">
                        <button onClick={() => handleSettleBill(o, 'cash')} className="px-2.5 py-1 text-[11px] bg-[#16382D] text-white cursor-pointer">Cash</button>
                        <button onClick={() => handleSettleBill(o, 'upi_counter')} className="px-2.5 py-1 text-[11px] border border-[#16382D] text-[#16382D] cursor-pointer">UPI</button>
                        <button onClick={() => window.print()} aria-label="Print receipt" className="p-1 text-[#30221B] cursor-pointer align-middle"><Printer className="w-3.5 h-3.5 inline" /></button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="bg-white border border-[#30221B]/12 p-6 space-y-4">
          <h2 className="font-display text-2xl font-semibold text-[#16382D]">Daily Cash Register</h2>
          {activeRegister ? (
            <>
              <p className="text-xs text-[#6A584E]">
                Shift opened with <span className="font-mono font-semibold text-[#16382D]">₹{activeRegister.openingBalance}</span>
              </p>
              <input
                type="number"
                value={closingCash}
                onChange={(e) => setClosingCash(e.target.value)}
                placeholder="Closing cash counted (₹)"
                className="w-full px-3 py-2 bg-[#F7F0E3] border border-[#30221B]/20 text-sm font-mono"
              />
              <button
                type="button"
                onClick={handleCloseRegister}
                className="w-full py-2.5 bg-[#16382D] text-white text-xs font-medium cursor-pointer"
              >
                Close & Reconcile Shift
              </button>
            </>
          ) : (
            <>
              <input
                type="number"
                value={openingCash}
                onChange={(e) => setOpeningCash(e.target.value)}
                placeholder="Opening float (₹)"
                className="w-full px-3 py-2 bg-[#F7F0E3] border border-[#30221B]/20 text-sm font-mono"
              />
              <button
                type="button"
                onClick={handleOpenRegister}
                className="w-full py-2.5 bg-[#16382D] text-white text-xs font-medium cursor-pointer"
              >
                Open Cash Register
              </button>
            </>
          )}
        </div>
      </div>
    </PortalShell>
  );
}
