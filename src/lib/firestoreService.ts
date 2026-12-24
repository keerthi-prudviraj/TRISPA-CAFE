import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  setDoc,
  updateDoc,
  deleteDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType, secureFetch } from './firebase.ts';
import type {
  AttendanceRecord,
  AuditLogEntry,
  Branch,
  CafeOrder,
  CafeTable,
  CashRegister,
  Category,
  Expense,
  FeedbackEntry,
  Ingredient,
  Offer,
  OrderStatus,
  Product,
  Reservation,
  ServiceRequest,
  StaffInvite,
  StaffRole,
  UserProfile,
} from '../types/cafe.ts';
import {
  INITIAL_BRANCHES,
  INITIAL_CATEGORIES,
  INITIAL_INGREDIENTS,
  INITIAL_OFFERS,
  INITIAL_PRODUCTS,
  INITIAL_TABLES,
} from '../data/catalog.ts';

export async function broadcastEvent(_channel: string, _type: string, _payload: Record<string, unknown>) {
  // Firestore listeners remain the source of truth; client-originated broadcasts are disabled.
}

export async function upsertUserProfile(profile: UserProfile): Promise<void> {
  const path = `users/${profile.uid}`;
  try {
    const ref = doc(db, 'users', profile.uid);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, profile);
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function fetchUserProfile(uid: string): Promise<UserProfile | null> {
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    return snap.exists() ? (snap.data() as UserProfile) : null;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `users/${uid}`);
  }
}

export async function updateUserProfile(uid: string, patch: Partial<UserProfile>): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', uid), { ...patch, updatedAt: new Date().toISOString() });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function fetchStaffRole(uid: string): Promise<StaffRole | null> {
  try {
    const snap = await getDoc(doc(db, 'staffRoles', uid));
    return snap.exists() ? (snap.data() as StaffRole) : null;
  } catch {
    return null;
  }
}

export async function fetchAllStaffRoles(): Promise<StaffRole[]> {
  try {
    const snap = await getDocs(query(collection(db, 'staffRoles'), limit(100)));
    return snap.docs.map((d) => d.data() as StaffRole);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'staffRoles');
  }
}

export async function saveStaffRole(role: StaffRole): Promise<void> {
  try {
    await setDoc(doc(db, 'staffRoles', role.uid), role);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `staffRoles/${role.uid}`);
  }
}

export async function toggleStaffActive(uid: string, active: boolean): Promise<void> {
  try {
    await updateDoc(doc(db, 'staffRoles', uid), { active, updatedAt: new Date().toISOString() });
    await broadcastEvent('all', 'staff:updated', { uid, active });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `staffRoles/${uid}`);
  }
}

export async function fetchBranchStaffRoles(branchId: string): Promise<StaffRole[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'staffRoles'), where('branchId', '==', branchId), limit(100)),
    );
    return snap.docs.map((d) => d.data() as StaffRole);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'staffRoles');
  }
}

export async function fetchStaffInvites(branchId?: string): Promise<StaffInvite[]> {
  try {
    const q = branchId
      ? query(collection(db, 'staffInvites'), where('branchId', '==', branchId), limit(100))
      : query(collection(db, 'staffInvites'), limit(150));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as StaffInvite)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'staffInvites');
  }
}

export async function saveStaffInvite(invite: StaffInvite): Promise<void> {
  const clean: StaffInvite = {
    ...invite,
    email: invite.email.trim().toLowerCase(),
    name: invite.name.trim().slice(0, 120),
    mobile: invite.mobile.trim().slice(0, 24),
  };
  try {
    await setDoc(doc(db, 'staffInvites', clean.id), clean);
    await broadcastEvent('all', 'staff:updated', { inviteId: clean.id });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `staffInvites/${clean.id}`);
  }
}

export async function updateStaffInvite(inviteId: string, patch: Partial<StaffInvite>): Promise<void> {
  try {
    await updateDoc(doc(db, 'staffInvites', inviteId), { ...patch, updatedAt: new Date().toISOString() });
    await broadcastEvent('all', 'staff:updated', { inviteId });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `staffInvites/${inviteId}`);
  }
}

export async function deleteStaffInvite(inviteId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'staffInvites', inviteId));
    await broadcastEvent('all', 'staff:updated', { inviteId });
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `staffInvites/${inviteId}`);
  }
}

export async function claimMatchingStaffInvite(
  uid: string,
  email: string,
  displayName: string,
): Promise<StaffRole | null> {
  const normalized = email.trim().toLowerCase();
  if (!normalized) return null;
  try {
    const snap = await getDocs(
      query(collection(db, 'staffInvites'), where('email', '==', normalized), limit(5)),
    );
    const activeInvite = snap.docs
      .map((d) => d.data() as StaffInvite)
      .find((inv) => inv.active && (!inv.claimedByUid || inv.claimedByUid === uid));
    if (!activeInvite) return null;

    const now = new Date().toISOString();
    const roleDoc: StaffRole = {
      uid,
      email: normalized,
      name: activeInvite.name || displayName || normalized.split('@')[0],
      mobile: activeInvite.mobile,
      role: activeInvite.role,
      branchId: activeInvite.branchId,
      shift: activeInvite.shift,
      permissions: activeInvite.permissions,
      inviteId: activeInvite.id,
      active: true,
      updatedAt: now,
    };
    const batch = writeBatch(db);
    batch.set(doc(db, 'staffRoles', uid), roleDoc);
    batch.update(doc(db, 'staffInvites', activeInvite.id), {
      claimedByUid: uid,
      updatedAt: now,
    });
    await batch.commit();
    return roleDoc;
  } catch {
    return null;
  }
}

export async function fetchAttendance(branchId?: string): Promise<AttendanceRecord[]> {
  try {
    const q = branchId
      ? query(collection(db, 'attendance'), where('branchId', '==', branchId), limit(100))
      : query(collection(db, 'attendance'), limit(150));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as AttendanceRecord)
      .sort((a, b) => b.checkInAt.localeCompare(a.checkInAt));
  } catch {
    return [];
  }
}

export async function saveAttendance(record: AttendanceRecord): Promise<void> {
  try {
    await setDoc(doc(db, 'attendance', record.id), record);
    await broadcastEvent(`branch:${record.branchId}`, 'attendance:updated', { id: record.id });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `attendance/${record.id}`);
  }
}

export async function updateAttendanceCheckOut(attendanceId: string, checkOutAt: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'attendance', attendanceId), { checkOutAt });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `attendance/${attendanceId}`);
  }
}

export async function recordAuditLog(entry: Omit<AuditLogEntry, 'id' | 'createdAt'>): Promise<void> {
  const id = `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const docData: AuditLogEntry = {
    ...entry,
    id,
    summary: entry.summary.slice(0, 300),
    createdAt: new Date().toISOString(),
  };
  try {
    await setDoc(doc(db, 'auditLogs', id), docData);
  } catch {
    // Non-fatal: audit log write failure should never block completed user action
  }
}

export async function fetchAuditLogs(branchId?: string): Promise<AuditLogEntry[]> {
  try {
    const q = branchId
      ? query(collection(db, 'auditLogs'), where('branchId', '==', branchId), limit(100))
      : query(collection(db, 'auditLogs'), limit(120));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as AuditLogEntry)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } catch {
    return [];
  }
}

export async function fetchCatalog() {
  try {
    const [bSnap, cSnap, pSnap, tSnap, oSnap] = await Promise.all([
      getDocs(query(collection(db, 'branches'), limit(50))),
      getDocs(query(collection(db, 'categories'), limit(50))),
      getDocs(query(collection(db, 'products'), limit(120))),
      getDocs(query(collection(db, 'tables'), limit(120))),
      getDocs(query(collection(db, 'offers'), limit(50))),
    ]);
    return {
      branches: bSnap.docs.map((d) => d.data() as Branch),
      categories: cSnap.docs.map((d) => d.data() as Category).sort((a, b) => a.sortOrder - b.sortOrder),
      products: pSnap.docs.map((d) => d.data() as Product),
      tables: tSnap.docs.map((d) => d.data() as CafeTable),
      offers: oSnap.docs.map((d) => d.data() as Offer),
    };
  } catch (err) {
    console.warn('Catalog fetch fallback to local bundle:', err);
    return { branches: [], categories: [], products: [], tables: [], offers: [] };
  }
}

export async function seedDatabaseOnce(): Promise<{ count: number }> {
  const batch = writeBatch(db);
  let count = 0;

  for (const b of INITIAL_BRANCHES) {
    batch.set(doc(db, 'branches', b.id), b);
    count++;
  }
  for (const c of INITIAL_CATEGORIES) {
    batch.set(doc(db, 'categories', c.id), c);
    count++;
  }
  for (const p of INITIAL_PRODUCTS) {
    const { variants: _v, addons: _a, ...clean } = p;
    batch.set(doc(db, 'products', p.id), clean);
    count++;
  }
  for (const t of INITIAL_TABLES) {
    batch.set(doc(db, 'tables', t.id), t);
    count++;
  }
  for (const o of INITIAL_OFFERS) {
    batch.set(doc(db, 'offers', o.id), o);
    count++;
  }
  for (const ing of INITIAL_INGREDIENTS) {
    batch.set(doc(db, 'ingredients', ing.id), ing);
    count++;
  }

  try {
    await batch.commit();
    return { count };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'batch_seed');
  }
}

export async function saveProduct(product: Product): Promise<void> {
  try {
    const { variants: _v, addons: _a, ...clean } = product;
    await setDoc(doc(db, 'products', product.id), clean);
    await broadcastEvent('all', 'catalog:updated', { productId: product.id });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `products/${product.id}`);
  }
}

export async function toggleProductAvailability(productId: string, available: boolean): Promise<void> {
  try {
    await updateDoc(doc(db, 'products', productId), { available });
    await broadcastEvent('all', 'product:availability', { productId, available });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `products/${productId}`);
  }
}

export async function deleteProduct(productId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'products', productId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `products/${productId}`);
  }
}

export async function saveBranch(branch: Branch): Promise<void> {
  try {
    await setDoc(doc(db, 'branches', branch.id), branch);
    await broadcastEvent('all', 'catalog:updated', { branchId: branch.id });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `branches/${branch.id}`);
  }
}

export async function deleteBranch(branchId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'branches', branchId));
    await broadcastEvent('all', 'catalog:updated', { branchId });
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `branches/${branchId}`);
  }
}

export async function saveOffer(offer: Offer): Promise<void> {
  try {
    await setDoc(doc(db, 'offers', offer.id), offer);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `offers/${offer.id}`);
  }
}

export async function updateOfferActive(offerId: string, active: boolean): Promise<void> {
  try {
    await updateDoc(doc(db, 'offers', offerId), { active });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `offers/${offerId}`);
  }
}

export async function deleteOffer(offerId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'offers', offerId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `offers/${offerId}`);
  }
}

export async function saveTable(table: CafeTable): Promise<void> {
  try {
    await setDoc(doc(db, 'tables', table.id), { ...table, updatedAt: new Date().toISOString() });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `tables/${table.id}`);
  }
}

export async function deleteTable(tableId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'tables', tableId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `tables/${tableId}`);
  }
}

export async function updateTableStatus(tableId: string, status: CafeTable['status']): Promise<void> {
  try {
    await updateDoc(doc(db, 'tables', tableId), { status, updatedAt: new Date().toISOString() });
    await broadcastEvent('all', 'table:updated', { tableId, status });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `tables/${tableId}`);
  }
}

export async function createOrder(order: CafeOrder, posDiscountPercent?: number): Promise<CafeOrder> {
  const res = await secureFetch('/api/orders', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      requestId: order.id, mode: posDiscountPercent === undefined ? 'customer' : 'pos',
      branchId: order.branchId, orderType: order.orderType,
      ...(order.orderType === 'dine_in' ? { tableId: order.tableId, tableNumber: order.tableNumber } : {}),
      items: order.items.map(i => ({ productId: i.productId, qty: i.qty, variant: i.variant, instructions: i.instructions })),
      notes: order.notes, couponCode: order.couponCode, loyaltyRedeemed: order.loyaltyRedeemed || 0,
      posDiscountPercent: posDiscountPercent || 0, paymentMethod: order.paymentMethod,
    }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Checkout failed.');
  return data as CafeOrder;
}

export async function updateOrderStatus(orderId: string, _branchId: string, status: OrderStatus, extra: Partial<CafeOrder> = {}): Promise<void> {
  const res = await secureFetch('/api/orders/' + encodeURIComponent(orderId) + '/status', {
    method: 'PATCH', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ status, paymentMethod: extra.paymentMethod }),
  });
  if (!res.ok) throw new Error((await res.json()).error || 'Order update failed.');
}

export async function createServiceRequest(req: ServiceRequest): Promise<void> {
  try {
    await setDoc(doc(db, 'serviceRequests', req.id), req);
    await broadcastEvent(`branch:${req.branchId}`, 'service:created', {
      requestId: req.id,
      tableNumber: req.tableNumber,
      type: req.type,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `serviceRequests/${req.id}`);
  }
}

export async function resolveServiceRequest(requestId: string, branchId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'serviceRequests', requestId), { status: 'resolved' });
    await broadcastEvent(`branch:${branchId}`, 'service:resolved', { requestId });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `serviceRequests/${requestId}`);
  }
}

export async function saveIngredient(ing: Ingredient): Promise<void> {
  try {
    await setDoc(doc(db, 'ingredients', ing.id), { ...ing, updatedAt: new Date().toISOString() });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `ingredients/${ing.id}`);
  }
}

export async function adjustIngredientStock(params: {
  ingredient: Ingredient;
  delta: number;
  reason: 'restock' | 'order_deduction' | 'wastage' | 'adjustment';
  note?: string;
  recordedBy: string;
}): Promise<number> {
  const nextStock = Math.max(0, Math.round((params.ingredient.currentStock + params.delta) * 100) / 100);
  const now = new Date().toISOString();
  const movementId = `mov-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const batch = writeBatch(db);
  batch.update(doc(db, 'ingredients', params.ingredient.id), {
    currentStock: nextStock,
    updatedAt: now,
  });
  batch.set(doc(db, 'stockMovements', movementId), {
    id: movementId,
    branchId: params.ingredient.branchId,
    ingredientId: params.ingredient.id,
    ingredientName: params.ingredient.name,
    delta: params.delta,
    reason: params.reason,
    ...(params.note ? { note: params.note.slice(0, 200) } : {}),
    recordedBy: params.recordedBy,
    createdAt: now,
  });
  try {
    await batch.commit();
    return nextStock;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `stockMovements/${movementId}`);
  }
}

export async function fetchStockMovements(branchId: string) {
  try {
    const snap = await getDocs(
      query(collection(db, 'stockMovements'), where('branchId', '==', branchId), limit(60)),
    );
    return snap.docs
      .map((d) => d.data() as {
        id: string;
        branchId: string;
        ingredientId: string;
        ingredientName: string;
        delta: number;
        reason: 'restock' | 'order_deduction' | 'wastage' | 'adjustment';
        note?: string;
        recordedBy: string;
        createdAt: string;
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } catch {
    return [];
  }
}

export async function fetchIngredients(branchId?: string): Promise<Ingredient[]> {
  try {
    const q = branchId
      ? query(collection(db, 'ingredients'), where('branchId', '==', branchId), limit(100))
      : query(collection(db, 'ingredients'), limit(150));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as Ingredient);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'ingredients');
  }
}

export async function saveExpense(exp: Expense): Promise<void> {
  try {
    await setDoc(doc(db, 'expenses', exp.id), exp);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `expenses/${exp.id}`);
  }
}

export async function fetchExpenses(branchId?: string): Promise<Expense[]> {
  try {
    const q = branchId
      ? query(collection(db, 'expenses'), where('branchId', '==', branchId), limit(100))
      : query(collection(db, 'expenses'), limit(200));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as Expense);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'expenses');
  }
}

export async function deleteExpense(expenseId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'expenses', expenseId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `expenses/${expenseId}`);
  }
}

export async function saveFeedback(entry: FeedbackEntry): Promise<void> {
  try {
    await setDoc(doc(db, 'feedback', entry.id), entry);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `feedback/${entry.id}`);
  }
}

export async function fetchFeedback(): Promise<FeedbackEntry[]> {
  try {
    const snap = await getDocs(query(collection(db, 'feedback'), limit(50)));
    return snap.docs.map((d) => d.data() as FeedbackEntry);
  } catch {
    return [];
  }
}

export async function deleteFeedback(feedbackId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'feedback', feedbackId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `feedback/${feedbackId}`);
  }
}

export async function saveCashRegister(reg: CashRegister): Promise<void> {
  try {
    await setDoc(doc(db, 'cashRegisters', reg.id), reg);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `cashRegisters/${reg.id}`);
  }
}

export async function fetchCashRegisters(branchId: string): Promise<CashRegister[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'cashRegisters'), where('branchId', '==', branchId), limit(30)),
    );
    return snap.docs.map((d) => d.data() as CashRegister);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'cashRegisters');
  }
}

export async function saveReservation(resv: Reservation): Promise<void> {
  try {
    await setDoc(doc(db, 'reservations', resv.id), resv);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `reservations/${resv.id}`);
  }
}

export async function fetchReservations(branchId?: string, customerId?: string): Promise<Reservation[]> {
  try {
    let q = query(collection(db, 'reservations'), limit(50));
    if (customerId) {
      q = query(collection(db, 'reservations'), where('customerId', '==', customerId), limit(50));
    } else if (branchId) {
      q = query(collection(db, 'reservations'), where('branchId', '==', branchId), limit(50));
    }
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as Reservation);
  } catch {
    return [];
  }
}

export async function updateReservationStatus(
  reservationId: string,
  status: Reservation['status'],
): Promise<void> {
  try {
    await updateDoc(doc(db, 'reservations', reservationId), { status });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `reservations/${reservationId}`);
  }
}

export async function fetchHealthStatus() {
  const res = await fetch('/api/health');
  if (!res.ok) throw new Error('Health check failed');
  return res.json();
}
