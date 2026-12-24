import { secureFetch } from '../lib/firebase.ts';
import { useEffect, useState } from 'react';
import { Download, RotateCw, Database, Plus, Trash2, Pencil } from 'lucide-react';
import { useCafe } from '../context/CafeContext.tsx';
import { PortalShell } from '../components/PortalShell.tsx';
import { StaffManagementPanel } from '../components/StaffManagementPanel.tsx';
import {
  adjustIngredientStock,
  deleteOffer,
  deleteProduct,
  deleteTable,
  fetchIngredients,
  fetchReservations,
  fetchStockMovements,
  saveIngredient,
  saveOffer,
  saveProduct,
  saveTable,
  seedDatabaseOnce,
  toggleProductAvailability,
  updateOfferActive,
  updateReservationStatus,
} from '../lib/firestoreService.ts';
import {
  KITCHEN_STATIONS,
  type CafeTable,
  type Ingredient,
  type KitchenStation,
  type Offer,
  type Product,
  type Reservation,
  type StockMovement,
} from '../types/cafe.ts';

type AdminTab = 'menu' | 'tables' | 'inventory' | 'offers' | 'reservations' | 'staff';

export function AdminPortal() {
  const { selectedBranch, products, categories, tables, offers, reloadCatalog, catalogFromDb, pushToast, authReady, user, isOwner, staffRole, canAccessPortal } = useCafe();
  const branchId = isOwner ? selectedBranch.id : staffRole?.branchId || selectedBranch.id;
  const [tab, setTab] = useState<AdminTab>('menu');
  const [seeding, setSeeding] = useState(false);

  // Menu creation / editing state
  const [editingProd, setEditingProd] = useState<Product | null>(null);
  const [prodName, setProdName] = useState('');
  const [prodPrice, setProdPrice] = useState('95');
  const [prodCost, setProdCost] = useState('28');
  const [prodCat, setProdCat] = useState(categories[0]?.id || 'tea-coffee');
  const [prodStation, setProdStation] = useState<KitchenStation>('Tea & Coffee');

  // Table QR preview state
  const [qrPreview, setQrPreview] = useState<{ table: CafeTable; dataUrl: string; qrUrl: string } | null>(null);
  const [newTableNum, setNewTableNum] = useState('');

  // Inventory state
  const [ingredients, setIngredients] = useState<Ingredient[]>([]);
  const [movements, setMovements] = useState<StockMovement[]>([]);
  const [ingName, setIngName] = useState('');
  const [ingUnit, setIngUnit] = useState('kg');
  const [ingStock, setIngStock] = useState('10');
  const [ingCost, setIngCost] = useState('120');

  // Offer state
  const [offerCode, setOfferCode] = useState('');
  const [offerTitle, setOfferTitle] = useState('');
  const [offerValue, setOfferValue] = useState('15');

  // Reservations state
  const [reservations, setReservations] = useState<Reservation[]>([]);

  const hasAdminAccess = Boolean(authReady && user && canAccessPortal('admin'));

  useEffect(() => {
    if (!hasAdminAccess) {
      setIngredients([]);
      setMovements([]);
      setReservations([]);
      return;
    }
    void fetchIngredients(selectedBranch.id).then(setIngredients).catch(() => {});
    void fetchStockMovements(selectedBranch.id).then(setMovements).catch(() => {});
    void fetchReservations(selectedBranch.id).then(setReservations).catch(() => {});
  }, [hasAdminAccess, selectedBranch.id]);

  const handleSeed = async () => {
    setSeeding(true);
    try {
      const res = await seedDatabaseOnce();
      await reloadCatalog();
      setIngredients(await fetchIngredients(selectedBranch.id));
      pushToast(`Synced ${res.count} menu, branch, table, offer & stock records to Firestore.`, 'success');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Database sync failed.', 'error');
    } finally {
      setSeeding(false);
    }
  };

  const resetProductForm = () => {
    setEditingProd(null);
    setProdName('');
    setProdPrice('95');
    setProdCost('28');
    setProdCat(categories[0]?.id || 'tea-coffee');
    setProdStation('Tea & Coffee');
  };

  const startEditProduct = (p: Product) => {
    setEditingProd(p);
    setProdName(p.name);
    setProdPrice(String(p.price));
    setProdCost(String(p.prepCost));
    setProdCat(p.categoryId);
    setProdStation(p.station);
  };

  const handleSaveProduct = async () => {
    if (!prodName.trim()) return;
    const slug = prodName.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 48);
    const prod: Product = editingProd
      ? {
          ...editingProd,
          name: prodName.trim(),
          categoryId: prodCat,
          station: prodStation,
          price: Math.max(0, Number(prodPrice) || 0),
          prepCost: Math.max(0, Number(prodCost) || 0),
        }
      : {
          id: `${slug}-${Date.now().toString().slice(-4)}`,
          name: prodName.trim(),
          categoryId: prodCat,
          station: prodStation,
          price: Math.max(0, Number(prodPrice) || 50),
          prepCost: Math.max(0, Number(prodCost) || 15),
          prepTimeMins: 6,
          available: true,
          isVeg: true,
          description: `Freshly prepared at our ${prodStation} station.`,
        };
    try {
      await saveProduct(prod);
      await reloadCatalog();
      resetProductForm();
      pushToast(editingProd ? `Updated "${prod.name}".` : `Saved "${prod.name}" to the live menu.`, 'success');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Could not save product.', 'error');
    }
  };

  const handleToggleProductStock = async (p: Product) => {
    try {
      await toggleProductAvailability(p.id, !p.available);
      await reloadCatalog();
      pushToast(`${p.name} marked ${!p.available ? 'In Stock' : 'Sold Out'}.`, 'info');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Could not update availability.', 'error');
    }
  };

  const handleGenerateQr = async (table: CafeTable, rotate = false) => {
    try {
      let target = table;
      if (rotate) {
        target = { ...table, qrVersion: table.qrVersion + 1, updatedAt: new Date().toISOString() };
        await saveTable(target);
        await reloadCatalog();
      }
      const res = await secureFetch('/api/qr/sign', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          branchId: target.branchId,
          tableId: target.id,
          tableNumber: target.number,
          qrVersion: target.qrVersion,
          origin: window.location.origin,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'QR signing failed');
      setQrPreview({ table: target, dataUrl: data.qrDataUrl, qrUrl: data.qrUrl });
      pushToast(`Generated signed QR v${target.qrVersion} for Table ${target.number}.`, 'success');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'QR error.', 'error');
    }
  };

  const handleToggleTableQr = async (t: CafeTable) => {
    try {
      await saveTable({ ...t, qrActive: !t.qrActive });
      await reloadCatalog();
      pushToast(`Table ${t.number} QR is now ${!t.qrActive ? 'active' : 'paused'}.`, 'info');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Unable to update table QR status.', 'error');
    }
  };

  const handleDeleteTable = async (t: CafeTable) => {
    try {
      await deleteTable(t.id);
      await reloadCatalog();
      if (qrPreview?.table.id === t.id) setQrPreview(null);
      pushToast(`Removed Table ${t.number}.`, 'info');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Unable to delete table.', 'error');
    }
  };

  const handleAddTable = async () => {
    const num = newTableNum.trim().padStart(2, '0');
    if (!newTableNum.trim()) return;
    const t: CafeTable = {
      id: `${selectedBranch.id}-t${num}`,
      branchId: selectedBranch.id,
      number: num,
      capacity: 4,
      status: 'Available',
      qrVersion: 1,
      qrActive: true,
      section: 'Main Hall',
      updatedAt: new Date().toISOString(),
    };
    await saveTable(t);
    await reloadCatalog();
    setNewTableNum('');
    pushToast(`Added Table ${num}.`, 'success');
  };

  const handleAddIngredient = async () => {
    if (!ingName.trim()) return;
    const ing: Ingredient = {
      id: `ing-${Date.now()}`,
      branchId: selectedBranch.id,
      name: ingName.trim(),
      unit: ingUnit,
      currentStock: Number(ingStock) || 0,
      minThreshold: 5,
      costPerUnit: Number(ingCost) || 0,
      updatedAt: new Date().toISOString(),
    };
    await saveIngredient(ing);
    setIngredients((prev) => [ing, ...prev]);
    setIngName('');
    pushToast(`Added ingredient "${ing.name}".`, 'success');
  };

  const handleAddOffer = async () => {
    if (!offerCode.trim() || !offerTitle.trim()) return;
    const offer: Offer = {
      id: `offer-${Date.now()}`,
      code: offerCode.trim().toUpperCase(),
      title: offerTitle.trim(),
      discountType: 'percentage',
      value: Number(offerValue) || 10,
      minOrderAmount: 199,
      branchId: selectedBranch.id,
      active: true,
      expiresAt: '2027-12-31',
    };
    await saveOffer(offer);
    await reloadCatalog();
    setOfferCode('');
    setOfferTitle('');
    pushToast(`Published offer ${offer.code}.`, 'success');
  };

  const handleReservationAction = async (resv: Reservation, status: Reservation['status']) => {
    try {
      await updateReservationStatus(resv.id, status);
      setReservations((prev) => prev.map((r) => (r.id === resv.id ? { ...r, status } : r)));
      pushToast(`Reservation for ${resv.customerName} ${status}.`, 'success');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Unable to update reservation.', 'error');
    }
  };

  const branchTables = tables.filter((t) => t.branchId === selectedBranch.id);

  return (
    <PortalShell
      portal="admin"
      title="Branch Administration"
      subtitle={`Manage live menu, signed table QR codes, inventory costing, offers, and reservations for ${selectedBranch.name}.`}
      actions={
        <button
          type="button"
          disabled={seeding}
          onClick={handleSeed}
          className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#16382D] text-white text-xs font-medium cursor-pointer"
        >
          <Database className="w-3.5 h-3.5" />
          {seeding ? 'Syncing...' : catalogFromDb ? 'Re-sync Catalog Seed' : 'Initialize Firestore Seed'}
        </button>
      }
    >
      <div className="flex flex-wrap items-center gap-2 border-b border-[#30221B]/12 mb-6">
        {(
          [
            { id: 'menu', label: 'Menu & Pricing' },
            { id: 'tables', label: 'Tables & QR Codes' },
            { id: 'inventory', label: 'Inventory' },
            { id: 'offers', label: 'Offers & Coupons' },
            { id: 'reservations', label: `Reservations (${reservations.filter((r) => r.status === 'pending').length})` },
            { id: 'staff', label: 'Branch Staff' },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`px-4 py-2.5 text-sm font-medium border-b-2 transition-colors cursor-pointer ${
              tab === t.id
                ? 'border-[#C69A55] text-[#16382D]'
                : 'border-transparent text-[#6A584E] hover:text-[#16382D]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'menu' && (
        <div className="space-y-6">
          <div className="bg-white border border-[#30221B]/12 p-5 grid grid-cols-1 md:grid-cols-6 gap-3 items-end">
            <div className="md:col-span-2">
              <label className="block text-xs text-[#6A584E] mb-1">
                {editingProd ? `Editing: ${editingProd.name}` : 'Item Name'}
              </label>
              <input value={prodName} onChange={(e) => setProdName(e.target.value)} placeholder="Zafrani Chai" className="w-full px-3 py-2 bg-[#F7F0E3] border border-[#30221B]/20 text-sm" />
            </div>
            <div>
              <label className="block text-xs text-[#6A584E] mb-1">Station</label>
              <select value={prodStation} onChange={(e) => setProdStation(e.target.value as KitchenStation)} className="w-full px-3 py-2 bg-[#F7F0E3] border border-[#30221B]/20 text-sm">
                {KITCHEN_STATIONS.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs text-[#6A584E] mb-1">Price (₹)</label>
              <input type="number" value={prodPrice} onChange={(e) => setProdPrice(e.target.value)} className="w-full px-3 py-2 bg-[#F7F0E3] border border-[#30221B]/20 text-sm font-mono" />
            </div>
            <div>
              <label className="block text-xs text-[#6A584E] mb-1">Prep Cost (₹)</label>
              <input type="number" value={prodCost} onChange={(e) => setProdCost(e.target.value)} className="w-full px-3 py-2 bg-[#F7F0E3] border border-[#30221B]/20 text-sm font-mono" />
            </div>
            <div className="flex gap-2">
              <button onClick={handleSaveProduct} className="flex-1 inline-flex items-center justify-center gap-1 py-2.5 px-3 bg-[#16382D] text-white text-xs font-medium cursor-pointer">
                <Plus className="w-3.5 h-3.5" /> {editingProd ? 'Update' : 'Add Item'}
              </button>
              {editingProd && (
                <button type="button" onClick={resetProductForm} className="px-2.5 py-2 border border-[#30221B]/20 text-xs cursor-pointer">
                  Cancel
                </button>
              )}
            </div>
          </div>

          <div className="bg-white border border-[#30221B]/12 overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[#30221B]/15 text-xs text-[#6A584E] text-left bg-[#F7F0E3]/50">
                  <th className="px-4 py-3">Product</th>
                  <th className="px-4 py-3">Station</th>
                  <th className="px-4 py-3 text-right">Price</th>
                  <th className="px-4 py-3 text-right">Prep Cost</th>
                  <th className="px-4 py-3 text-right">Margin</th>
                  <th className="px-4 py-3">Stock</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="font-mono tabular-nums">
                {products.map((p) => {
                  const margin = p.price > 0 ? Math.round(((p.price - p.prepCost) / p.price) * 100) : 0;
                  return (
                    <tr key={p.id} className="border-b border-[#30221B]/8 hover:bg-[#F7F0E3]/30">
                      <td className="px-4 py-2.5 font-sans font-medium text-[#30221B]">{p.name}</td>
                      <td className="px-4 py-2.5 font-sans text-xs text-[#6A584E]">{p.station}</td>
                      <td className="px-4 py-2.5 text-right">₹{p.price}</td>
                      <td className="px-4 py-2.5 text-right text-[#6A584E]">₹{p.prepCost}</td>
                      <td className="px-4 py-2.5 text-right text-[#16382D]">{margin}%</td>
                      <td className="px-4 py-2.5">
                        <button
                          type="button"
                          onClick={() => handleToggleProductStock(p)}
                          className={`px-2 py-0.5 text-[11px] font-sans border cursor-pointer ${
                            p.available ? 'border-[#16382D] text-[#16382D]' : 'border-[#7A2021] text-[#7A2021]'
                          }`}
                        >
                          {p.available ? 'In Stock' : 'Sold Out'}
                        </button>
                      </td>
                      <td className="px-4 py-2.5 text-right space-x-1 whitespace-nowrap">
                        <button
                          type="button"
                          aria-label={`Edit ${p.name}`}
                          onClick={() => startEditProduct(p)}
                          className="p-1.5 text-[#16382D] hover:bg-[#EFE5D3] cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        {isOwner && (
                          <button
                            type="button"
                            aria-label={`Delete ${p.name}`}
                            onClick={async () => {
                              try {
                                await deleteProduct(p.id);
                                await reloadCatalog();
                                pushToast(`Removed ${p.name}.`, 'info');
                              } catch (err) {
                                pushToast(err instanceof Error ? err.message : 'Unable to remove product.', 'error');
                              }
                            }}
                            className="p-1.5 text-[#7A2021] hover:bg-[#FDF2F2] cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'tables' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-4">
            <div className="flex gap-2">
              <input value={newTableNum} onChange={(e) => setNewTableNum(e.target.value)} placeholder="New table # (e.g. 06)" className="px-3 py-2 bg-white border border-[#30221B]/20 text-sm font-mono w-48" />
              <button onClick={handleAddTable} className="px-4 py-2 bg-[#16382D] text-white text-xs font-medium cursor-pointer">Add Table</button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {branchTables.map((t) => (
                <div key={t.id} className="bg-white border border-[#30221B]/12 p-5">
                  <div className="flex items-center justify-between mb-1">
                    <span className="font-mono text-lg font-bold text-[#16382D]">Table {t.number}</span>
                    <button
                      type="button"
                      onClick={() => handleToggleTableQr(t)}
                      className={`px-2 py-0.5 text-[11px] border cursor-pointer ${
                        t.qrActive ? 'border-[#16382D] text-[#16382D]' : 'border-[#7A2021] text-[#7A2021]'
                      }`}
                    >
                      {t.qrActive ? `QR v${t.qrVersion} On` : 'QR Paused'}
                    </button>
                  </div>
                  <p className="text-xs text-[#6A584E] mb-4">{t.section || 'Main Hall'} · {t.capacity} seats · {t.status}</p>
                  <div className="flex gap-2">
                    <button onClick={() => handleGenerateQr(t, false)} className="flex-1 py-2 bg-[#16382D] text-white text-xs font-medium cursor-pointer">
                      Show QR
                    </button>
                    <button onClick={() => handleGenerateQr(t, true)} className="inline-flex items-center justify-center gap-1 px-3 py-2 border border-[#16382D] text-[#16382D] text-xs font-medium cursor-pointer">
                      <RotateCw className="w-3 h-3" /> Rotate
                    </button>
                    <button
                      type="button"
                      aria-label={`Delete Table ${t.number}`}
                      onClick={() => handleDeleteTable(t)}
                      className="px-2.5 py-2 border border-[#7A2021]/40 text-[#7A2021] hover:bg-[#FDF2F2] cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white border border-[#30221B]/12 p-6 text-center h-fit">
            {qrPreview ? (
              <>
                <p className="text-xs text-[#C69A55] font-medium mb-1">HMAC-SHA256 Signed QR</p>
                <h3 className="font-display text-2xl font-semibold text-[#16382D] mb-4">
                  Table {qrPreview.table.number} (v{qrPreview.table.qrVersion})
                </h3>
                <img src={qrPreview.dataUrl} alt={`QR code for Table ${qrPreview.table.number}`} className="w-56 h-56 mx-auto border border-[#30221B]/15 mb-4" />
                <p className="text-[11px] font-mono text-[#6A584E] break-all mb-4">{qrPreview.qrUrl}</p>
                <a
                  href={qrPreview.dataUrl}
                  download={`trispa-${selectedBranch.id}-table-${qrPreview.table.number}.png`}
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 bg-[#16382D] text-white text-xs font-medium"
                >
                  <Download className="w-3.5 h-3.5" /> Download PNG
                </a>
              </>
            ) : (
              <p className="text-sm text-[#6A584E] py-16">Select a table to generate its tamper-resistant signed QR code.</p>
            )}
          </div>
        </div>
      )}

      {tab === 'inventory' && (
        <div className="space-y-6">
          <div className="bg-white border border-[#30221B]/12 p-5 grid grid-cols-1 md:grid-cols-6 gap-3 items-end">
            <div className="md:col-span-2">
              <label className="block text-xs text-[#6A584E] mb-1">Ingredient</label>
              <input value={ingName} onChange={(e) => setIngName(e.target.value)} placeholder="Cardamom Pods" className="w-full px-3 py-2 bg-[#F7F0E3] border border-[#30221B]/20 text-sm" />
            </div>
            <div>
              <label className="block text-xs text-[#6A584E] mb-1">Unit</label>
              <select value={ingUnit} onChange={(e) => setIngUnit(e.target.value)} className="w-full px-3 py-2 bg-[#F7F0E3] border border-[#30221B]/20 text-sm">
                <option value="kg">kg</option>
                <option value="L">L</option>
                <option value="pcs">pcs</option>
                <option value="pkts">pkts</option>
              </select>
            </div>
            <div>
              <label className="block text-xs text-[#6A584E] mb-1">Stock ({ingUnit})</label>
              <input type="number" value={ingStock} onChange={(e) => setIngStock(e.target.value)} className="w-full px-3 py-2 bg-[#F7F0E3] border border-[#30221B]/20 text-sm font-mono" />
            </div>
            <div>
              <label className="block text-xs text-[#6A584E] mb-1">Cost / Unit (₹)</label>
              <input type="number" value={ingCost} onChange={(e) => setIngCost(e.target.value)} className="w-full px-3 py-2 bg-[#F7F0E3] border border-[#30221B]/20 text-sm font-mono" />
            </div>
            <button onClick={handleAddIngredient} className="py-2.5 px-4 bg-[#16382D] text-white text-xs font-medium cursor-pointer">Save Stock</button>
          </div>

          <div className="bg-white border border-[#30221B]/12 overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[#30221B]/15 text-xs text-[#6A584E] text-left">
                  <th className="px-4 py-3">Ingredient</th>
                  <th className="px-4 py-3 text-right">Stock</th>
                  <th className="px-4 py-3 text-right">Threshold</th>
                  <th className="px-4 py-3 text-right">Cost / Unit</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Adjust</th>
                </tr>
              </thead>
              <tbody className="font-mono tabular-nums">
                {ingredients.length === 0 ? (
                  <tr><td colSpan={6} className="px-4 py-8 text-center font-sans text-[#6A584E]">Click &ldquo;Initialize Firestore Seed&rdquo; or add an ingredient above.</td></tr>
                ) : (
                  ingredients.map((ing) => {
                    const low = ing.currentStock <= ing.minThreshold;
                    const applyAdjust = async (delta: number, reason: StockMovement['reason']) => {
                      if (!user) return;
                      const next = await adjustIngredientStock({
                        ingredient: ing,
                        delta,
                        reason,
                        recordedBy: user.uid,
                      });
                      setIngredients((prev) =>
                        prev.map((row) => (row.id === ing.id ? { ...row, currentStock: next } : row)),
                      );
                      setMovements(await fetchStockMovements(selectedBranch.id));
                      pushToast(`Updated ${ing.name} (${reason}).`, 'success');
                    };
                    return (
                      <tr key={ing.id} className="border-b border-[#30221B]/8">
                        <td className="px-4 py-2.5 font-sans font-medium">{ing.name}</td>
                        <td className="px-4 py-2.5 text-right">{ing.currentStock} {ing.unit}</td>
                        <td className="px-4 py-2.5 text-right text-[#6A584E]">{ing.minThreshold} {ing.unit}</td>
                        <td className="px-4 py-2.5 text-right">₹{ing.costPerUnit}</td>
                        <td className={`px-4 py-2.5 font-sans text-xs font-medium ${low ? 'text-[#7A2021]' : 'text-[#16382D]'}`}>
                          {low ? 'Low Stock Alert' : 'Nominal'}
                        </td>
                        <td className="px-4 py-2.5 text-right space-x-1.5 whitespace-nowrap">
                          <button type="button" onClick={() => applyAdjust(5, 'restock')} className="px-2 py-1 text-[11px] bg-[#16382D] text-white cursor-pointer">+5</button>
                          <button type="button" onClick={() => applyAdjust(-1, 'wastage')} className="px-2 py-1 text-[11px] border border-[#7A2021] text-[#7A2021] cursor-pointer">-1 Waste</button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {movements.length > 0 && (
            <div className="bg-white border border-[#30221B]/12 p-5">
              <h3 className="font-display text-xl font-semibold text-[#16382D] mb-3">Recent Stock Movements</h3>
              <div className="space-y-1.5 text-xs font-mono">
                {movements.slice(0, 12).map((m) => (
                  <div key={m.id} className="flex justify-between pb-1.5 border-b border-[#30221B]/8">
                    <span className="font-sans">{m.ingredientName} · <span className="capitalize text-[#6A584E]">{m.reason.replace('_', ' ')}</span></span>
                    <span className={m.delta >= 0 ? 'text-[#16382D]' : 'text-[#7A2021]'}>
                      {m.delta >= 0 ? `+${m.delta}` : m.delta}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {tab === 'offers' && (
        <div className="space-y-6">
          <div className="bg-white border border-[#30221B]/12 p-5 grid grid-cols-1 md:grid-cols-4 gap-3 items-end">
            <input value={offerCode} onChange={(e) => setOfferCode(e.target.value)} placeholder="Code (e.g. CHAI20)" className="px-3 py-2 bg-[#F7F0E3] border border-[#30221B]/20 text-sm font-mono uppercase" />
            <input value={offerTitle} onChange={(e) => setOfferTitle(e.target.value)} placeholder="Offer title" className="px-3 py-2 bg-[#F7F0E3] border border-[#30221B]/20 text-sm" />
            <input type="number" value={offerValue} onChange={(e) => setOfferValue(e.target.value)} placeholder="% Discount" className="px-3 py-2 bg-[#F7F0E3] border border-[#30221B]/20 text-sm font-mono" />
            <button onClick={handleAddOffer} className="py-2.5 px-4 bg-[#16382D] text-white text-xs font-medium cursor-pointer">Publish Offer</button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {offers.map((o) => (
              <div key={o.id} className="bg-white border border-[#30221B]/12 p-5 flex flex-col justify-between gap-4">
                <div>
                  <div className="flex items-center justify-between">
                    <p className="font-mono text-sm font-bold text-[#16382D]">{o.code}</p>
                    <button
                      type="button"
                      onClick={async () => {
                        await updateOfferActive(o.id, !o.active);
                        await reloadCatalog();
                        pushToast(`${o.code} is now ${!o.active ? 'active' : 'paused'}.`, 'info');
                      }}
                      className={`px-2 py-0.5 text-[11px] border cursor-pointer ${
                        o.active ? 'border-[#16382D] text-[#16382D]' : 'border-[#7A2021] text-[#7A2021]'
                      }`}
                    >
                      {o.active ? 'Active' : 'Paused'}
                    </button>
                  </div>
                  <p className="text-sm mt-1">{o.title}</p>
                  <p className="text-xs text-[#6A584E] mt-2">Min ₹{o.minOrderAmount} · {o.discountType === 'percentage' ? `${o.value}%` : `₹${o.value}`}</p>
                </div>
                {isOwner && (
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await deleteOffer(o.id);
                        await reloadCatalog();
                        pushToast(`Removed offer ${o.code}.`, 'info');
                      } catch (err) {
                        pushToast(err instanceof Error ? err.message : 'Unable to remove offer.', 'error');
                      }
                    }}
                    className="inline-flex items-center gap-1 self-start text-[11px] text-[#7A2021] hover:underline cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" /> Delete Offer
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'reservations' && (
        <div className="bg-white border border-[#30221B]/12 p-6">
          {reservations.length === 0 ? (
            <p className="text-sm text-[#6A584E] text-center py-8">No table reservations for {selectedBranch.name} yet.</p>
          ) : (
            <div className="space-y-3">
              {reservations.map((r) => (
                <div key={r.id} className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#30221B]/10 text-sm">
                  <div>
                    <p className="font-semibold text-[#16382D]">
                      {r.customerName} · {r.partySize} guests
                    </p>
                    <p className="text-xs text-[#6A584E] font-mono">
                      {r.reservedFor} · <span className="capitalize font-sans">{r.status}</span>
                    </p>
                  </div>
                  <div className="flex gap-2">
                    {r.status !== 'confirmed' && (
                      <button
                        type="button"
                        onClick={() => handleReservationAction(r, 'confirmed')}
                        className="px-3 py-1.5 bg-[#16382D] text-white text-xs font-medium cursor-pointer"
                      >
                        Confirm
                      </button>
                    )}
                    {r.status !== 'cancelled' && (
                      <button
                        type="button"
                        onClick={() => handleReservationAction(r, 'cancelled')}
                        className="px-3 py-1.5 border border-[#7A2021] text-[#7A2021] text-xs font-medium cursor-pointer"
                      >
                        Cancel
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
      {tab === 'staff' && (
        <StaffManagementPanel scope={isOwner ? 'owner' : 'admin'} branchFilterId={branchId} />
      )}
    </PortalShell>
  );
}
