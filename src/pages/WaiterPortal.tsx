import { useEffect, useRef, useState } from 'react';
import { collection, limit, onSnapshot, query, where } from 'firebase/firestore';
import { Check, Bell } from 'lucide-react';
import { db } from '../lib/firebase.ts';
import { useCafe } from '../context/CafeContext.tsx';
import { PortalShell } from '../components/PortalShell.tsx';
import { resolveServiceRequest, updateOrderStatus, updateTableStatus } from '../lib/firestoreService.ts';
import { useRealtimeSocket } from '../hooks/useRealtimeSocket.ts';
import { playKitchenChime } from '../lib/chime.ts';
import type { CafeOrder, CafeTable, ServiceRequest } from '../types/cafe.ts';

export function WaiterPortal() {
  const { selectedBranch, tables, reloadCatalog, pushToast, user, authReady, canAccessPortal, isOwner, staffRole } = useCafe();
  const branchId = isOwner ? selectedBranch.id : staffRole?.branchId || selectedBranch.id;

  const [readyOrders, setReadyOrders] = useState<CafeOrder[]>([]);
  const [requests, setRequests] = useState<ServiceRequest[]>([]);
  const seenReadyRef = useRef<Set<string>>(new Set());

  useRealtimeSocket(`branch:${branchId}`, (evt) => {
    if (evt.type === 'order:updated' && evt.payload?.status === 'Ready') {
      playKitchenChime();
    }
  });

  const hasWaiterAccess = Boolean(authReady && user && canAccessPortal('waiter'));

  useEffect(() => {
    if (!hasWaiterAccess) {
      setReadyOrders([]);
      setRequests([]);
      seenReadyRef.current = new Set();
      return;
    }
    const oq = query(collection(db, 'orders'), where('branchId', '==', branchId), limit(60));
    const u1 = onSnapshot(
      oq,
      (snap) => {
        const list = snap.docs
          .map((d) => d.data() as CafeOrder)
          .filter((o) => ['Ready', 'Partially Ready'].includes(o.status));
        if (seenReadyRef.current.size > 0) {
          const fresh = list.find((o) => !seenReadyRef.current.has(o.id));
          if (fresh) {
            playKitchenChime();
            pushToast(`Order ${fresh.orderNumber} is Ready for pickup!`, 'info');
          }
        }
        seenReadyRef.current = new Set(list.map((o) => o.id));
        setReadyOrders(list);
      },
      () => {},
    );

    const rq = query(collection(db, 'serviceRequests'), where('branchId', '==', branchId), limit(40));
    const u2 = onSnapshot(
      rq,
      (snap) => {
        setRequests(
          snap.docs
            .map((d) => d.data() as ServiceRequest)
            .filter((r) => r.status === 'open')
            .sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
        );
      },
      () => {},
    );

    return () => {
      u1();
      u2();
    };
  }, [branchId, hasWaiterAccess, pushToast]);

  const branchTables = tables.filter((t) => t.branchId === branchId);

  const handleServe = async (order: CafeOrder) => {
    try {
      await updateOrderStatus(order.id, order.branchId, 'Served');
      if (order.tableId) {
        await updateTableStatus(order.tableId, 'Served').catch(() => {});
      }
      pushToast(`Order ${order.orderNumber} marked Served.`, 'success');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Action failed.', 'error');
    }
  };

  const handleResolve = async (req: ServiceRequest) => {
    try {
      await resolveServiceRequest(req.id, req.branchId);
      pushToast(`Resolved ${req.type} request for Table ${req.tableNumber}.`, 'success');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Action failed.', 'error');
    }
  };

  const handleTableState = async (table: CafeTable, status: CafeTable['status']) => {
    try {
      await updateTableStatus(table.id, status);
      await reloadCatalog();
      pushToast(`Table ${table.number} updated to ${status}.`, 'info');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Unable to update table.', 'error');
    }
  };

  return (
    <PortalShell
      portal="waiter"
      title="Waiter Service Floor"
      subtitle={`Ready-to-serve pickup queue, guest calls, and table states for ${selectedBranch.name}.`}
    >
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 mb-10">
        {/* Pickup Queue */}
        <section>
          <h2 className="font-display text-2xl font-semibold text-[#16382D] mb-4">
            Ready for Pickup ({readyOrders.length})
          </h2>
          {readyOrders.length === 0 ? (
            <div className="bg-white border border-[#30221B]/12 p-8 text-sm text-[#6A584E]">
              No dishes awaiting table delivery right now.
            </div>
          ) : (
            <div className="space-y-4">
              {readyOrders.map((order) => (
                <div key={order.id} className="bg-white border border-[#C69A55] p-5 flex flex-col gap-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="font-mono text-base font-bold text-[#16382D]">{order.orderNumber}</p>
                      <p className="text-xs text-[#6A584E]">
                        {order.tableNumber ? `Table ${order.tableNumber}` : 'Takeaway Counter'} · {order.status}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleServe(order)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#16382D] text-white text-xs font-medium cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" /> Mark Served
                    </button>
                  </div>
                  <p className="text-sm text-[#30221B]">
                    {order.items.map((i) => `${i.qty}× ${i.name}`).join(', ')}
                  </p>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Live Guest Requests */}
        <section>
          <h2 className="font-display text-2xl font-semibold text-[#16382D] mb-4">
            Table Assistance Calls ({requests.length})
          </h2>
          {requests.length === 0 ? (
            <div className="bg-white border border-[#30221B]/12 p-8 text-sm text-[#6A584E]">
              No open water, tissue, assistance, or bill calls.
            </div>
          ) : (
            <div className="space-y-3">
              {requests.map((req) => (
                <div key={req.id} className="bg-white border border-[#30221B]/15 p-4 flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <Bell className="w-4 h-4 text-[#C69A55] shrink-0" />
                    <div>
                      <p className="text-sm font-semibold text-[#16382D] capitalize">
                        Table {req.tableNumber} — {req.type} request
                      </p>
                      {req.note && <p className="text-xs text-[#6A584E]">{req.note}</p>}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleResolve(req)}
                    className="px-3.5 py-1.5 border border-[#16382D] text-[#16382D] text-xs font-medium hover:bg-[#EFE5D3] cursor-pointer"
                  >
                    Done
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Floor Table Board */}
      <section>
        <h2 className="font-display text-2xl font-semibold text-[#16382D] mb-4">Floor Tables</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {branchTables.map((table) => (
            <div key={table.id} className="bg-white border border-[#30221B]/12 p-5">
              <div className="flex items-center justify-between mb-2">
                <span className="font-mono text-lg font-bold text-[#16382D]">Table {table.number}</span>
                <span className="text-xs text-[#6A584E]">{table.capacity} seats</span>
              </div>
              <p className="text-xs font-medium text-[#C69A55] mb-4">{table.status}</p>
              <div className="grid grid-cols-2 gap-1.5">
                {(['Available', 'Occupied', 'Cleaning', 'Bill Requested'] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => handleTableState(table, st)}
                    className={`py-1.5 px-2 text-[11px] border cursor-pointer ${
                      table.status === st
                        ? 'bg-[#16382D] text-white border-[#16382D]'
                        : 'border-[#30221B]/15 text-[#30221B] hover:bg-[#F7F0E3]'
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      </section>
    </PortalShell>
  );
}
