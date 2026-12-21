import { useEffect, useMemo, useState } from 'react';
import { collection, limit, onSnapshot, query } from 'firebase/firestore';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts';
import { Download, ShieldCheck, Store, Trash2, Star, Pencil, Plus, History } from 'lucide-react';
import { db } from '../lib/firebase.ts';
import { useCafe } from '../context/CafeContext.tsx';
import { PortalShell } from '../components/PortalShell.tsx';
import { StaffManagementPanel } from '../components/StaffManagementPanel.tsx';
import {
  deleteBranch,
  deleteExpense,
  deleteFeedback,
  fetchAuditLogs,
  fetchExpenses,
  fetchFeedback,
  fetchHealthStatus,
  saveBranch,
  saveExpense,
} from '../lib/firestoreService.ts';
import type { AuditLogEntry, Branch, CafeOrder, Expense, FeedbackEntry } from '../types/cafe.ts';

interface HealthPayload {
  status: string;
  uptimeSeconds: number;
  integrations: {
    qrSigning: { configured: boolean; persistentSecret: boolean; source?: string };
    razorpay: { configured: boolean; webhookConfigured: boolean };
    firebase?: { configured: boolean };
    websocket: { activeClients: number };
  };
}

export function OwnerPortal() {
  const { branches, selectedBranch, reloadCatalog, user, authReady, canAccessPortal, pushToast } = useCafe();
  const [ownerTab, setOwnerTab] = useState<'overview' | 'staff' | 'audit'>('overview');
  const [orders, setOrders] = useState<CafeOrder[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [feedback, setFeedback] = useState<FeedbackEntry[]>([]);
  const [health, setHealth] = useState<HealthPayload | null>(null);

  // Add expense form
  const [expCategory, setExpCategory] = useState('Dairy & Supplies');
  const [expDesc, setExpDesc] = useState('');
  const [expAmount, setExpAmount] = useState('');

  // Branch editor form
  const [editingBranchId, setEditingBranchId] = useState<string | null>(null);
  const [branchName, setBranchName] = useState('');
  const [branchCity, setBranchCity] = useState('');
  const [branchAddress, setBranchAddress] = useState('');
  const [branchPhone, setBranchPhone] = useState('');
  const [branchHours, setBranchHours] = useState('7:00 AM – 11:00 PM');
  const [branchGst, setBranchGst] = useState('');
  const [branchTax, setBranchTax] = useState('5');
  const [savingBranch, setSavingBranch] = useState(false);

  const hasOwnerAccess = Boolean(authReady && user && canAccessPortal('owner'));

  useEffect(() => {
    if (!hasOwnerAccess) {
      setOrders([]);
      setExpenses([]);
      setAuditLogs([]);
      setFeedback([]);
      return;
    }
    const unsub = onSnapshot(
      query(collection(db, 'orders'), limit(200)),
      (snap) => {
        setOrders(snap.docs.map((d) => d.data() as CafeOrder));
      },
      () => {},
    );
    void fetchExpenses().then(setExpenses).catch(() => {});
    void fetchAuditLogs().then(setAuditLogs).catch(() => {});
    void fetchFeedback().then(setFeedback).catch(() => {});
    void fetchHealthStatus().then(setHealth).catch(() => {});
    return unsub;
  }, [hasOwnerAccess]);

  const metrics = useMemo(() => {
    const valid = orders.filter((o) => o.status !== 'Cancelled');
    const revenue = valid.reduce((s, o) => s + o.totalAmount, 0);
    const tax = valid.reduce((s, o) => s + o.taxAmount, 0);
    const prepCost = valid.reduce(
      (s, o) => s + o.items.reduce((is, item) => is + (item.prepCost || 0) * item.qty, 0),
      0,
    );
    const totalExpenses = expenses.reduce((s, e) => s + e.amount, 0);
    const completed = orders.filter((o) => o.status === 'Completed').length;
    const cancelled = orders.filter((o) => o.status === 'Cancelled').length;
    const active = orders.filter((o) => ['Order Placed', 'Accepted', 'Preparing', 'Ready', 'Served'].includes(o.status)).length;
    const avgBill = valid.length ? revenue / valid.length : 0;
    const netRevenue = revenue - tax;
    const grossProfit = Math.max(0, netRevenue - prepCost);
    const netProfit = grossProfit - totalExpenses;
    return { revenue, tax, prepCost, totalExpenses, completed, cancelled, active, avgBill, grossProfit, netProfit, totalOrders: orders.length };
  }, [orders, expenses]);

  const branchChartData = useMemo(() => {
    return branches.map((b) => {
      const bOrders = orders.filter((o) => o.branchId === b.id && o.status !== 'Cancelled');
      return {
        branch: b.name.replace('TRISPA ', ''),
        revenue: Math.round(bOrders.reduce((s, o) => s + o.totalAmount, 0)),
        orders: bOrders.length,
      };
    });
  }, [branches, orders]);

  const resetBranchForm = () => {
    setEditingBranchId(null);
    setBranchName('');
    setBranchCity('');
    setBranchAddress('');
    setBranchPhone('');
    setBranchHours('7:00 AM – 11:00 PM');
    setBranchGst('');
    setBranchTax('5');
  };

  const handleEditBranch = (b: Branch) => {
    setEditingBranchId(b.id);
    setBranchName(b.name);
    setBranchCity(b.city);
    setBranchAddress(b.address);
    setBranchPhone(b.phone);
    setBranchHours(b.hours);
    setBranchGst(b.gstNumber || '');
    setBranchTax(String(b.taxRatePercent));
  };

  const handleSaveBranch = async () => {
    if (!branchName.trim() || !branchCity.trim()) {
      pushToast('Please enter a branch name and city.', 'error');
      return;
    }
    setSavingBranch(true);
    try {
      const slug = `${branchCity.trim().slice(0, 3)}-${branchName.trim()}`
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 48);
      const id = editingBranchId || `${slug || 'branch'}-${Date.now().toString().slice(-4)}`;
      const taxNum = Math.min(40, Math.max(0, Number(branchTax) || 0));
      const payload: Branch = {
        id,
        name: branchName.trim().slice(0, 120),
        city: branchCity.trim().slice(0, 80),
        address: branchAddress.trim().slice(0, 300),
        phone: branchPhone.trim().slice(0, 24),
        hours: (branchHours.trim() || '7:00 AM – 11:00 PM').slice(0, 120),
        ...(branchGst.trim() ? { gstNumber: branchGst.trim().slice(0, 40) } : {}),
        taxRatePercent: taxNum,
        active: true,
      };
      await saveBranch(payload);
      await reloadCatalog();
      resetBranchForm();
      pushToast(`Saved branch "${payload.name}".`, 'success');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Unable to save branch.', 'error');
    } finally {
      setSavingBranch(false);
    }
  };

  const handleDeleteBranch = async (b: Branch) => {
    if (branches.length <= 1) {
      pushToast('Keep at least one active café branch.', 'info');
      return;
    }
    try {
      await deleteBranch(b.id);
      await reloadCatalog();
      if (editingBranchId === b.id) resetBranchForm();
      pushToast(`Removed ${b.name}.`, 'info');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Unable to delete branch.', 'error');
    }
  };

  const handleExportCsv = () => {
    const headers = ['OrderNumber', 'Branch', 'Table', 'Status', 'Payment', 'Subtotal', 'Tax', 'Total', 'CreatedAt'];
    const rows = orders.map((o) =>
      [o.orderNumber, o.branchId, o.tableNumber || 'Takeaway', o.status, o.paymentMethod, o.subtotal, o.taxAmount, o.totalAmount, o.createdAt].join(','),
    );
    const csv = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `trispa-orders-report-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    pushToast('Exported CSV report.', 'success');
  };

  const handleAddExpense = async () => {
    if (!user || !expDesc.trim() || !expAmount || Number(expAmount) <= 0) return;
    const entry: Expense = {
      id: `exp-${Date.now()}`,
      branchId: selectedBranch.id,
      category: expCategory,
      description: expDesc.trim(),
      amount: Number(expAmount),
      recordedBy: user.uid,
      createdAt: new Date().toISOString(),
    };
    await saveExpense(entry);
    setExpenses((prev) => [entry, ...prev]);
    setExpDesc('');
    setExpAmount('');
    pushToast('Recorded operating expense.', 'success');
  };

  const handleDeleteExpense = async (expenseId: string) => {
    try {
      await deleteExpense(expenseId);
      setExpenses((prev) => prev.filter((e) => e.id !== expenseId));
      pushToast('Removed expense entry.', 'info');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Unable to delete expense.', 'error');
    }
  };

  const handleDeleteFeedback = async (id: string) => {
    try {
      await deleteFeedback(id);
      setFeedback((prev) => prev.filter((f) => f.id !== id));
      pushToast('Removed guest note.', 'info');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Could not delete feedback.', 'error');
    }
  };

  return (
    <PortalShell
      portal="owner"
      title="Owner Command Dashboard"
      subtitle="Live multi-branch financials, branch setup, expenses, staff management, attendance, audit logs, and service readiness."
      actions={
        <button
          type="button"
          onClick={handleExportCsv}
          className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#16382D] text-white text-xs font-medium cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" /> Export Orders CSV
        </button>
      }
    >
      <div className="flex flex-wrap items-center gap-2 border-b border-[#30221B]/12 mb-6">
        {(
          [
            { id: 'overview', label: 'Overview & Branches' },
            { id: 'staff', label: 'Staff & Attendance' },
            { id: 'audit', label: `Audit Logs (${auditLogs.length})` },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => {
              setOwnerTab(t.id);
              if (t.id === 'audit') void fetchAuditLogs().then(setAuditLogs).catch(() => {});
            }}
            className={`px-4 py-2.5 text-sm font-medium border-b-2 transition-colors cursor-pointer ${
              ownerTab === t.id
                ? 'border-[#C69A55] text-[#16382D]'
                : 'border-transparent text-[#6A584E] hover:text-[#16382D]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {ownerTab === 'staff' && (
        <StaffManagementPanel scope="owner" branchFilterId={selectedBranch.id} />
      )}

      {ownerTab === 'audit' && (
        <div className="bg-white border border-[#30221B]/12 p-6 space-y-4">
          <div className="flex items-center gap-2 text-[#16382D]">
            <History className="w-5 h-5 text-[#C69A55]" />
            <h2 className="font-display text-2xl font-semibold">Security & Operations Audit Log</h2>
          </div>
          {auditLogs.length === 0 ? (
            <p className="text-xs text-[#6A584E]">No audit events recorded yet.</p>
          ) : (
            <div className="space-y-2 text-xs">
              {auditLogs.map((log) => (
                <div key={log.id} className="flex flex-wrap justify-between gap-2 pb-2 border-b border-[#30221B]/8">
                  <div>
                    <p className="font-medium text-[#16382D]">{log.summary}</p>
                    <p className="text-[#6A584E] text-[11px]">
                      {log.actorEmail} ({log.actorRole}) · {log.action}
                    </p>
                  </div>
                  <span className="font-mono text-[11px] text-[#6A584E]">
                    {new Date(log.createdAt).toLocaleString()}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {ownerTab === 'overview' && (
      <>
      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        {[
          { label: 'Gross Revenue', value: `₹${metrics.revenue.toFixed(0)}`, sub: `Tax collected: ₹${metrics.tax.toFixed(0)}` },
          { label: 'Total Orders', value: String(metrics.totalOrders), sub: `${metrics.active} active · ${metrics.completed} done · ${metrics.cancelled} cancelled` },
          { label: 'Avg Bill Value', value: `₹${metrics.avgBill.toFixed(0)}`, sub: 'Excludes cancelled orders' },
          { label: 'Est. Net Profit', value: `₹${metrics.netProfit.toFixed(0)}`, sub: `Expenses: ₹${metrics.totalExpenses.toFixed(0)}` },
        ].map((kpi) => (
          <div key={kpi.label} className="bg-white border border-[#30221B]/12 p-5">
            <p className="text-xs text-[#6A584E] mb-1">{kpi.label}</p>
            <p className="font-mono text-3xl font-semibold text-[#16382D] tabular-nums">{kpi.value}</p>
            <p className="text-[11px] text-[#6A584E] mt-1">{kpi.sub}</p>
          </div>
        ))}
      </div>

      {/* Charts + Health */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-8">
        <div className="lg:col-span-2 bg-white border border-[#30221B]/12 p-6">
          <h2 className="font-display text-2xl font-semibold text-[#16382D] mb-4">Branch Revenue Comparison (₹)</h2>
          <div className="h-[260px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={branchChartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E5DDD0" />
                <XAxis dataKey="branch" tick={{ fontSize: 12, fill: '#30221B' }} />
                <YAxis tick={{ fontSize: 12, fill: '#6A584E' }} />
                <Tooltip />
                <Bar dataKey="revenue" fill="#16382D" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white border border-[#30221B]/12 p-6 space-y-3">
          <div className="flex items-center gap-2 text-[#16382D]">
            <ShieldCheck className="w-5 h-5 text-[#C69A55]" />
            <h2 className="font-display text-2xl font-semibold">Service Readiness</h2>
          </div>
          {health ? (
            <ul className="space-y-2.5 text-xs pt-2">
              <li className="flex justify-between pb-2 border-b border-[#30221B]/8">
                <span>Firebase Auth & Firestore</span>
                <span className="font-medium text-[#16382D]">Connected</span>
              </li>
              <li className="flex justify-between pb-2 border-b border-[#30221B]/8">
                <span>Signed QR Key</span>
                <span className="font-medium text-[#16382D]">
                  {health.integrations.qrSigning.persistentSecret
                    ? `Persistent (${health.integrations.qrSigning.source === 'env' ? 'ENV' : 'Server Key'})`
                    : 'Active (Memory)'}
                </span>
              </li>
              <li className="flex justify-between pb-2 border-b border-[#30221B]/8">
                <span>Cash at Counter</span>
                <span className="font-medium text-[#16382D]">Enabled</span>
              </li>
              <li className="flex justify-between pb-2 border-b border-[#30221B]/8">
                <span>Razorpay Online (Optional)</span>
                <span className={health.integrations.razorpay.configured ? 'text-[#16382D] font-medium' : 'text-[#6A584E]'}>
                  {health.integrations.razorpay.configured ? 'Configured' : 'Optional · Not Set'}
                </span>
              </li>
              <li className="flex justify-between">
                <span>WebSocket Clients</span>
                <span className="font-mono">{health.integrations.websocket.activeClients}</span>
              </li>
            </ul>
          ) : (
            <p className="text-xs text-[#6A584E]">Checking server integration status...</p>
          )}
        </div>
      </div>

      {/* Café Branches & GST Setup */}
      <div className="bg-white border border-[#30221B]/12 p-6 mb-8 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-[#16382D]">
            <Store className="w-5 h-5 text-[#C69A55]" />
            <h2 className="font-display text-2xl font-semibold">Café Branches & GST Settings</h2>
          </div>
          {editingBranchId && (
            <button type="button" onClick={resetBranchForm} className="text-xs text-[#6A584E] underline cursor-pointer">
              Cancel edit
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <input value={branchName} onChange={(e) => setBranchName(e.target.value)} placeholder="Branch Name (e.g. TRISPA Madhapur)" className="px-3 py-2 bg-[#F7F0E3] border border-[#30221B]/20 text-xs" />
          <input value={branchCity} onChange={(e) => setBranchCity(e.target.value)} placeholder="City" className="px-3 py-2 bg-[#F7F0E3] border border-[#30221B]/20 text-xs" />
          <input value={branchPhone} onChange={(e) => setBranchPhone(e.target.value)} placeholder="Phone (+91 ...)" className="px-3 py-2 bg-[#F7F0E3] border border-[#30221B]/20 text-xs font-mono" />
          <input value={branchHours} onChange={(e) => setBranchHours(e.target.value)} placeholder="Hours (7:00 AM – 11:00 PM)" className="px-3 py-2 bg-[#F7F0E3] border border-[#30221B]/20 text-xs" />
          <input value={branchAddress} onChange={(e) => setBranchAddress(e.target.value)} placeholder="Full street address" className="md:col-span-2 px-3 py-2 bg-[#F7F0E3] border border-[#30221B]/20 text-xs" />
          <input value={branchGst} onChange={(e) => setBranchGst(e.target.value)} placeholder="GSTIN (optional)" className="px-3 py-2 bg-[#F7F0E3] border border-[#30221B]/20 text-xs font-mono uppercase" />
          <div className="flex gap-2">
            <input type="number" min={0} max={40} value={branchTax} onChange={(e) => setBranchTax(e.target.value)} placeholder="GST %" className="w-20 px-2.5 py-2 bg-[#F7F0E3] border border-[#30221B]/20 text-xs font-mono" />
            <button
              type="button"
              disabled={savingBranch}
              onClick={handleSaveBranch}
              className="flex-1 inline-flex items-center justify-center gap-1 px-3 py-2 bg-[#16382D] text-white text-xs font-medium cursor-pointer disabled:opacity-50"
            >
              <Plus className="w-3.5 h-3.5" /> {editingBranchId ? 'Update' : 'Add Branch'}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2">
          {branches.map((b) => (
            <div key={b.id} className="border border-[#30221B]/12 bg-[#F7F0E3]/40 p-4 flex flex-col justify-between gap-3">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <p className="font-semibold text-sm text-[#16382D]">{b.name}</p>
                  <span className="font-mono text-[11px] text-[#6A584E]">GST {b.taxRatePercent}%</span>
                </div>
                <p className="text-xs text-[#6A584E] mt-1">{b.city} · {b.phone}</p>
                <p className="text-[11px] text-[#6A584E] mt-0.5">{b.address}</p>
                <p className="text-[11px] text-[#6A584E] mt-0.5">{b.hours}{b.gstNumber ? ` · ${b.gstNumber}` : ''}</p>
              </div>
              <div className="flex items-center gap-2 pt-2 border-t border-[#30221B]/10">
                <button
                  type="button"
                  onClick={() => handleEditBranch(b)}
                  className="inline-flex items-center gap-1 px-3 py-1 border border-[#16382D] text-[#16382D] text-[11px] font-medium cursor-pointer"
                >
                  <Pencil className="w-3 h-3" /> Edit
                </button>
                <button
                  type="button"
                  onClick={() => handleDeleteBranch(b)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-[#7A2021] text-[11px] hover:bg-[#FDF2F2] cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" /> Remove
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Operating Expenses & Guest Feedback */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-8">
        <div className="bg-white border border-[#30221B]/12 p-6 space-y-4">
          <h2 className="font-display text-2xl font-semibold text-[#16382D]">Operating Expenses</h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input value={expCategory} onChange={(e) => setExpCategory(e.target.value)} placeholder="Category" className="px-3 py-2 bg-[#F7F0E3] border border-[#30221B]/20 text-xs" />
            <input value={expDesc} onChange={(e) => setExpDesc(e.target.value)} placeholder="Description" className="px-3 py-2 bg-[#F7F0E3] border border-[#30221B]/20 text-xs" />
            <input type="number" value={expAmount} onChange={(e) => setExpAmount(e.target.value)} placeholder="Amount (₹)" className="px-3 py-2 bg-[#F7F0E3] border border-[#30221B]/20 text-xs font-mono" />
          </div>
          <button onClick={handleAddExpense} className="px-4 py-2 bg-[#16382D] text-white text-xs font-medium cursor-pointer">Record Expense</button>
          <div className="space-y-2 pt-2 max-h-52 overflow-y-auto">
            {expenses.length === 0 ? (
              <p className="text-xs text-[#6A584E]">No operating expenses recorded yet.</p>
            ) : (
              expenses.map((e) => (
                <div key={e.id} className="flex items-center justify-between gap-2 text-xs pb-2 border-b border-[#30221B]/8">
                  <span className="truncate">{e.category} — {e.description}</span>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="font-mono">₹{e.amount}</span>
                    <button
                      type="button"
                      aria-label={`Delete expense ${e.description}`}
                      onClick={() => handleDeleteExpense(e.id)}
                      className="p-1 text-[#7A2021] hover:bg-[#FDF2F2] cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="bg-white border border-[#30221B]/12 p-6 space-y-4">
          <div className="flex items-center gap-2 text-[#16382D]">
            <Star className="w-5 h-5 text-[#C69A55]" />
            <h2 className="font-display text-2xl font-semibold">Guest Feedback</h2>
          </div>
          {feedback.length === 0 ? (
            <p className="text-xs text-[#6A584E]">No guest reviews submitted yet.</p>
          ) : (
            <div className="space-y-3 max-h-64 overflow-y-auto">
              {feedback.map((f) => (
                <div key={f.id} className="border border-[#30221B]/10 p-4 flex justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold text-[#16382D]">
                      {f.customerName} · <span className="font-mono text-[#C69A55]">{f.rating}/5</span>
                    </p>
                    <p className="text-xs text-[#6A584E] mt-1">{f.comment}</p>
                  </div>
                  <button
                    type="button"
                    aria-label="Delete feedback"
                    onClick={() => handleDeleteFeedback(f.id)}
                    className="p-1.5 text-[#7A2021] hover:bg-[#FDF2F2] self-start cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
      </>
      )}
    </PortalShell>
  );
}
