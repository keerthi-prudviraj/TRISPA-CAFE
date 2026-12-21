import { useEffect, useMemo, useRef, useState } from 'react';
import { collection, limit, onSnapshot, query, where } from 'firebase/firestore';
import { Volume2, VolumeX, Clock } from 'lucide-react';
import { db } from '../lib/firebase.ts';
import { useCafe } from '../context/CafeContext.tsx';
import { PortalShell } from '../components/PortalShell.tsx';
import { toggleProductAvailability, updateOrderStatus } from '../lib/firestoreService.ts';
import { useRealtimeSocket } from '../hooks/useRealtimeSocket.ts';
import { playKitchenChime } from '../lib/chime.ts';
import { KITCHEN_STATIONS, type CafeOrder, type KitchenStation } from '../types/cafe.ts';

export function KitchenPortal() {
  const { selectedBranch, products, reloadCatalog, pushToast, user, authReady, canAccessPortal, isOwner, staffRole } = useCafe();
  const branchId = isOwner ? selectedBranch.id : staffRole?.branchId || selectedBranch.id;

  const [orders, setOrders] = useState<CafeOrder[]>([]);
  const [stationFilter, setStationFilter] = useState<'All' | KitchenStation>('All');
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [nowMs, setNowMs] = useState(Date.now());
  const seenIdsRef = useRef<Set<string>>(new Set());

  const { connected } = useRealtimeSocket(`branch:${branchId}`, (evt) => {
    if (evt.type === 'order:created' && soundEnabled) {
      playKitchenChime();
    }
  });

  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, []);

  const hasKitchenAccess = Boolean(authReady && user && canAccessPortal('kitchen'));

  useEffect(() => {
    if (!hasKitchenAccess) {
      setOrders([]);
      return;
    }
    const q = query(collection(db, 'orders'), where('branchId', '==', branchId), limit(60));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const rows = snap.docs
          .map((d) => d.data() as CafeOrder)
          .filter((o) => ['Order Placed', 'Accepted', 'Preparing', 'Partially Ready'].includes(o.status))
          .sort((a, b) => a.createdAt.localeCompare(b.createdAt));

        if (seenIdsRef.current.size > 0 && soundEnabled) {
          const hasNew = rows.some((r) => !seenIdsRef.current.has(r.id));
          if (hasNew) playKitchenChime();
        }
        seenIdsRef.current = new Set(rows.map((r) => r.id));
        setOrders(rows);
      },
      () => {},
    );
    return unsub;
  }, [branchId, soundEnabled, hasKitchenAccess]);

  const filteredOrders = useMemo(() => {
    if (stationFilter === 'All') return orders;
    return orders.filter((o) => o.items.some((i) => i.station === stationFilter));
  }, [orders, stationFilter]);

  const handleStatus = async (order: CafeOrder, next: CafeOrder['status']) => {
    try {
      await updateOrderStatus(order.id, order.branchId, next);
      pushToast(`${order.orderNumber} marked ${next}.`, 'success');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Status update failed.', 'error');
    }
  };

  const handleToggleStock = async (productId: string, current: boolean) => {
    try {
      await toggleProductAvailability(productId, !current);
      await reloadCatalog();
      pushToast(`Item marked ${!current ? 'Available' : 'Out of Stock'}.`, 'info');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Could not update stock flag.', 'error');
    }
  };

  return (
    <PortalShell
      portal="kitchen"
      title="Kitchen Display System"
      subtitle={`Live KOT routing for ${selectedBranch.name} · ${connected ? 'Real-time connected' : 'Syncing'}`}
      actions={
        <button
          type="button"
          onClick={() => setSoundEnabled((v) => !v)}
          className="inline-flex items-center gap-2 px-3.5 py-2 bg-white border border-[#30221B]/20 text-xs font-medium cursor-pointer"
        >
          {soundEnabled ? <Volume2 className="w-4 h-4 text-[#16382D]" /> : <VolumeX className="w-4 h-4 text-[#6A584E]" />}
          {soundEnabled ? 'Chime On' : 'Chime Muted'}
        </button>
      }
    >
      {/* Station Filter Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-3 mb-6">
        {(['All', ...KITCHEN_STATIONS] as const).map((st) => (
          <button
            key={st}
            type="button"
            onClick={() => setStationFilter(st)}
            className={`px-3.5 py-2 text-xs font-medium whitespace-nowrap border cursor-pointer ${
              stationFilter === st
                ? 'bg-[#16382D] text-white border-[#16382D]'
                : 'bg-white text-[#30221B] border-[#30221B]/15'
            }`}
          >
            {st}
          </button>
        ))}
      </div>

      {/* Live KOT Grid */}
      {filteredOrders.length === 0 ? (
        <div className="bg-white border border-[#30221B]/12 p-12 text-center mb-10">
          <p className="font-display text-2xl text-[#16382D] mb-1">All tickets cleared</p>
          <p className="text-sm text-[#6A584E]">Incoming orders from QR tables and the counter will appear here instantaneously.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5 mb-12">
          {filteredOrders.map((order) => {
            const elapsedMins = Math.max(0, Math.floor((nowMs - new Date(order.createdAt).getTime()) / 60_000));
            const delayed = elapsedMins >= 15;
            const visibleItems =
              stationFilter === 'All' ? order.items : order.items.filter((i) => i.station === stationFilter);

            return (
              <div
                key={order.id}
                className={`bg-white border flex flex-col ${
                  delayed ? 'border-[#7A2021]' : 'border-[#30221B]/20'
                }`}
              >
                <div className={`px-5 py-3.5 flex items-center justify-between border-b ${delayed ? 'bg-[#FDF2F2] border-[#7A2021]/20' : 'bg-[#EFE5D3]/60 border-[#30221B]/10'}`}>
                  <div>
                    <p className="font-mono text-base font-bold text-[#16382D]">{order.orderNumber}</p>
                    <p className="text-xs text-[#6A584E]">
                      {order.tableNumber ? `Table ${order.tableNumber}` : 'Takeaway'} · {order.status}
                    </p>
                  </div>
                  <div className={`inline-flex items-center gap-1 font-mono text-xs tabular-nums ${delayed ? 'text-[#7A2021] font-semibold' : 'text-[#30221B]'}`}>
                    <Clock className="w-3.5 h-3.5" />
                    {elapsedMins}m {delayed ? '(Delayed)' : ''}
                  </div>
                </div>

                <div className="p-5 flex-1 space-y-3">
                  {visibleItems.map((item, idx) => (
                    <div key={`${item.productId}-${idx}`} className="flex items-start justify-between gap-3 pb-2.5 border-b border-[#30221B]/8 last:border-b-0">
                      <div>
                        <p className="text-base font-semibold text-[#30221B]">
                          <span className="font-mono text-[#16382D] mr-2">{item.qty}×</span>
                          {item.name}
                        </p>
                        <p className="text-xs text-[#6A584E]">
                          {item.station}
                          {item.variant ? ` · ${item.variant}` : ''}
                        </p>
                        {item.instructions && (
                          <p className="text-xs text-[#7A2021] mt-1 font-medium">Note: {item.instructions}</p>
                        )}
                      </div>
                    </div>
                  ))}
                  {order.notes && (
                    <p className="text-xs bg-[#F7F0E3] p-2.5 text-[#30221B]">Order note: {order.notes}</p>
                  )}
                </div>

                <div className="p-4 border-t border-[#30221B]/10 grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    disabled={order.status !== 'Order Placed'}
                    onClick={() => handleStatus(order, 'Accepted')}
                    className="py-2.5 text-xs font-semibold border border-[#16382D] text-[#16382D] hover:bg-[#EFE5D3] disabled:opacity-35 cursor-pointer"
                  >
                    Accept
                  </button>
                  <button
                    type="button"
                    disabled={order.status === 'Preparing'}
                    onClick={() => handleStatus(order, 'Preparing')}
                    className="py-2.5 text-xs font-semibold bg-[#C69A55] text-[#0F2820] hover:bg-[#DFBC80] disabled:opacity-35 cursor-pointer"
                  >
                    Preparing
                  </button>
                  <button
                    type="button"
                    onClick={() => handleStatus(order, 'Ready')}
                    className="py-2.5 text-xs font-semibold bg-[#16382D] text-white hover:bg-[#0F2820] cursor-pointer"
                  >
                    Ready
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Out-of-stock Station Control */}
      <div className="bg-white border border-[#30221B]/12 p-6">
        <h2 className="font-display text-2xl font-semibold text-[#16382D] mb-1">Station Stock Toggle</h2>
        <p className="text-xs text-[#6A584E] mb-4">Quickly pause any sold-out item across customer QR menus.</p>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
          {products
            .filter((p) => stationFilter === 'All' || p.station === stationFilter)
            .slice(0, 15)
            .map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => handleToggleStock(p.id, p.available)}
                className={`p-2.5 text-left text-xs border transition-colors cursor-pointer ${
                  p.available
                    ? 'bg-[#F7F0E3]/50 border-[#30221B]/15 text-[#30221B]'
                    : 'bg-[#FDF2F2] border-[#7A2021]/40 text-[#7A2021]'
                }`}
              >
                <span className="font-medium block truncate">{p.name}</span>
                <span className="text-[10px] opacity-80">{p.available ? 'In stock' : 'Out of stock'}</span>
              </button>
            ))}
        </div>
      </div>
    </PortalShell>
  );
}
