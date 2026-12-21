import { useEffect, useState } from 'react';
import { UserPlus, Pencil, CheckCircle2, Clock, Trash2 } from 'lucide-react';
import { useCafe } from '../context/CafeContext.tsx';
import {
  deleteStaffInvite,
  fetchAllStaffRoles,
  fetchAttendance,
  fetchBranchStaffRoles,
  fetchStaffInvites,
  recordAuditLog,
  saveAttendance,
  saveStaffInvite,
  saveStaffRole,
  toggleStaffActive,
  updateAttendanceCheckOut,
  updateStaffInvite,
} from '../lib/firestoreService.ts';
import {
  ALL_PERMISSIONS,
  DEFAULT_ROLE_PERMISSIONS,
  type AttendanceRecord,
  type StaffInvite,
  type StaffPermission,
  type StaffRole,
  type WorkShift,
} from '../types/cafe.ts';

interface StaffManagementPanelProps {
  scope: 'owner' | 'admin';
  branchFilterId: string;
}

const SHIFTS: WorkShift[] = ['Morning', 'Evening', 'Full Day', 'Night'];

export function StaffManagementPanel({ scope, branchFilterId }: StaffManagementPanelProps) {
  const { branches, user, effectiveRole, isOwner, pushToast } = useCafe();
  const [invites, setInvites] = useState<StaffInvite[]>([]);
  const [staffRoles, setStaffRoles] = useState<StaffRole[]>([]);
  const [attendance, setAttendance] = useState<AttendanceRecord[]>([]);
  const [loading, setLoading] = useState(true);

  // Employee invite / edit form
  const [editingInviteId, setEditingInviteId] = useState<string | null>(null);
  const [empName, setEmpName] = useState('');
  const [empEmail, setEmpEmail] = useState('');
  const [empMobile, setEmpMobile] = useState('');
  const [empRole, setEmpRole] = useState<StaffRole['role']>('kitchen');
  const [empBranch, setEmpBranch] = useState(branchFilterId);
  const [empShift, setEmpShift] = useState<WorkShift>('Morning');
  const [empPerms, setEmpPerms] = useState<StaffPermission[]>(DEFAULT_ROLE_PERMISSIONS.kitchen);
  const [saving, setSaving] = useState(false);

  const allowedRoles: StaffRole['role'][] =
    scope === 'owner'
      ? ['admin', 'kitchen', 'waiter', 'cashier', 'owner']
      : ['kitchen', 'waiter', 'cashier'];

  useEffect(() => {
    setEmpBranch(branchFilterId);
  }, [branchFilterId]);

  const loadAll = async () => {
    setLoading(true);
    try {
      const targetBranch = scope === 'owner' ? undefined : branchFilterId;
      const [invList, roleList, attList] = await Promise.all([
        fetchStaffInvites(targetBranch),
        scope === 'owner' ? fetchAllStaffRoles() : fetchBranchStaffRoles(branchFilterId),
        fetchAttendance(targetBranch),
      ]);
      setInvites(invList);
      setStaffRoles(roleList);
      setAttendance(attList);
    } catch {
      // Keep UI calm if initial rules/data are empty
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAll();
  }, [scope, branchFilterId]);

  const resetForm = () => {
    setEditingInviteId(null);
    setEmpName('');
    setEmpEmail('');
    setEmpMobile('');
    setEmpRole('kitchen');
    setEmpBranch(branchFilterId);
    setEmpShift('Morning');
    setEmpPerms(DEFAULT_ROLE_PERMISSIONS.kitchen);
  };

  const handleRoleChange = (nextRole: StaffRole['role']) => {
    setEmpRole(nextRole);
    setEmpPerms(DEFAULT_ROLE_PERMISSIONS[nextRole]);
  };

  const togglePermission = (perm: StaffPermission) => {
    setEmpPerms((prev) =>
      prev.includes(perm) ? prev.filter((p) => p !== perm) : [...prev, perm],
    );
  };

  const handleStartEdit = (inv: StaffInvite) => {
    setEditingInviteId(inv.id);
    setEmpName(inv.name);
    setEmpEmail(inv.email);
    setEmpMobile(inv.mobile);
    setEmpRole(inv.role);
    setEmpBranch(inv.branchId);
    setEmpShift(inv.shift);
    setEmpPerms(inv.permissions || DEFAULT_ROLE_PERMISSIONS[inv.role]);
  };

  const handleSaveEmployee = async () => {
    if (!user) return;
    if (!empName.trim() || !empEmail.trim()) {
      pushToast('Please enter employee name and email address.', 'error');
      return;
    }
    const cleanEmail = empEmail.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      pushToast('Please enter a valid email address.', 'error');
      return;
    }
    if (scope === 'admin' && !['kitchen', 'waiter', 'cashier'].includes(empRole)) {
      pushToast('Branch admins can only manage kitchen, waiter, and cashier roles.', 'error');
      return;
    }

    setSaving(true);
    try {
      const now = new Date().toISOString();
      const targetBranch = scope === 'owner' ? empBranch : branchFilterId;
      const existing = editingInviteId ? invites.find((i) => i.id === editingInviteId) : null;
      const id =
        editingInviteId ||
        `inv-${cleanEmail.replace(/[^a-z0-9]/g, '').slice(0, 24)}-${Date.now().toString().slice(-4)}`;

      const record: StaffInvite = {
        id,
        email: cleanEmail,
        name: empName.trim().slice(0, 120),
        mobile: empMobile.trim().slice(0, 24),
        role: empRole,
        branchId: targetBranch,
        shift: empShift,
        permissions: empPerms.length ? empPerms : DEFAULT_ROLE_PERMISSIONS[empRole],
        active: existing ? existing.active : true,
        ...(existing?.claimedByUid ? { claimedByUid: existing.claimedByUid } : {}),
        invitedBy: existing?.invitedBy || user.uid,
        createdAt: existing?.createdAt || now,
        updatedAt: now,
      };

      await saveStaffInvite(record);

      // Sync linked staffRoles doc immediately if the employee already claimed this invite
      if (existing?.claimedByUid) {
        const linked = staffRoles.find((r) => r.uid === existing.claimedByUid);
        await saveStaffRole({
          uid: existing.claimedByUid,
          email: record.email,
          name: record.name,
          mobile: record.mobile,
          role: record.role,
          branchId: record.branchId,
          shift: record.shift,
          permissions: record.permissions,
          inviteId: record.id,
          active: linked ? linked.active : record.active,
          updatedAt: now,
        });
      }

      await recordAuditLog({
        actorUid: user.uid,
        actorEmail: user.email || '',
        actorRole: effectiveRole,
        action: existing ? 'staff.updated' : 'staff.invited',
        targetType: 'staffInvite',
        targetId: record.id,
        branchId: record.branchId,
        summary: `${existing ? 'Updated' : 'Invited'} ${record.name} (${record.email}) as ${record.role} (${record.shift})`,
      });

      resetForm();
      await loadAll();
      pushToast(
        existing
          ? `Updated ${record.name}.`
          : `Invited ${record.name}. They can now sign in at /login/${record.role}.`,
        'success',
      );
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Unable to save employee.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleInviteActive = async (inv: StaffInvite) => {
    if (!user) return;
    const next = !inv.active;
    try {
      await updateStaffInvite(inv.id, { active: next });
      if (inv.claimedByUid) {
        await toggleStaffActive(inv.claimedByUid, next);
      }
      await recordAuditLog({
        actorUid: user.uid,
        actorEmail: user.email || '',
        actorRole: effectiveRole,
        action: next ? 'staff.activated' : 'staff.deactivated',
        targetType: 'staffInvite',
        targetId: inv.id,
        branchId: inv.branchId,
        summary: `${next ? 'Activated' : 'Deactivated'} ${inv.name} (${inv.email})`,
      });
      await loadAll();
      pushToast(`${inv.name} is now ${next ? 'active' : 'deactivated'}.`, 'info');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Could not update status.', 'error');
    }
  };

  const handleDeleteInvite = async (inv: StaffInvite) => {
    if (!user || !isOwner) return;
    try {
      await deleteStaffInvite(inv.id);
      if (inv.claimedByUid) {
        await toggleStaffActive(inv.claimedByUid, false).catch(() => {});
      }
      await recordAuditLog({
        actorUid: user.uid,
        actorEmail: user.email || '',
        actorRole: effectiveRole,
        action: 'staff.removed',
        targetType: 'staffInvite',
        targetId: inv.id,
        branchId: inv.branchId,
        summary: `Removed employee invite ${inv.name} (${inv.email})`,
      });
      await loadAll();
      pushToast(`Removed ${inv.name}.`, 'info');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Could not remove employee.', 'error');
    }
  };

  const today = new Date().toISOString().slice(0, 10);

  const handleCheckIn = async (inv: StaffInvite, status: AttendanceRecord['status']) => {
    if (!user) return;
    try {
      const now = new Date().toISOString();
      const record: AttendanceRecord = {
        id: `att-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        employeeKey: inv.id,
        ...(inv.claimedByUid ? { employeeUid: inv.claimedByUid } : {}),
        employeeEmail: inv.email,
        employeeName: inv.name,
        branchId: inv.branchId,
        shift: inv.shift,
        date: today,
        status,
        checkInAt: now,
        recordedBy: user.uid,
      };
      await saveAttendance(record);
      await recordAuditLog({
        actorUid: user.uid,
        actorEmail: user.email || '',
        actorRole: effectiveRole,
        action: 'attendance.checkin',
        targetType: 'attendance',
        targetId: record.id,
        branchId: inv.branchId,
        summary: `Marked ${inv.name} ${status} for ${inv.shift} shift`,
      });
      await loadAll();
      pushToast(`Checked in ${inv.name} (${status}).`, 'success');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Could not record attendance.', 'error');
    }
  };

  const handleCheckOut = async (rec: AttendanceRecord) => {
    try {
      const now = new Date().toISOString();
      await updateAttendanceCheckOut(rec.id, now);
      setAttendance((prev) => prev.map((a) => (a.id === rec.id ? { ...a, checkOutAt: now } : a)));
      pushToast(`Checked out ${rec.employeeName}.`, 'info');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Could not check out.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      {/* Invite / Edit Employee Form */}
      <div className="bg-white border border-[#30221B]/12 p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-[#16382D]">
            <UserPlus className="w-5 h-5 text-[#C69A55]" />
            <h2 className="font-display text-2xl font-semibold">
              {editingInviteId ? `Edit Employee: ${empName}` : 'Invite & Create Employee'}
            </h2>
          </div>
          {editingInviteId && (
            <button type="button" onClick={resetForm} className="text-xs text-[#6A584E] underline cursor-pointer">
              Cancel edit
            </button>
          )}
        </div>
        <p className="text-xs text-[#6A584E]">
          Employees activate automatically the first time they sign in with their verified invited email at their dedicated portal login (e.g. <span className="font-mono">/login/{empRole}</span>).
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs text-[#6A584E] mb-1">Full Name</label>
            <input value={empName} onChange={(e) => setEmpName(e.target.value)} placeholder="Ravi Kumar" className="w-full px-3 py-2 bg-[#F7F0E3] border border-[#30221B]/20 text-xs" />
          </div>
          <div>
            <label className="block text-xs text-[#6A584E] mb-1">Email Address</label>
            <input type="email" value={empEmail} disabled={Boolean(editingInviteId)} onChange={(e) => setEmpEmail(e.target.value)} placeholder="ravi@yourcafe.com" className="w-full px-3 py-2 bg-[#F7F0E3] border border-[#30221B]/20 text-xs disabled:opacity-60" />
          </div>
          <div>
            <label className="block text-xs text-[#6A584E] mb-1">Mobile Number</label>
            <input type="tel" value={empMobile} onChange={(e) => setEmpMobile(e.target.value)} placeholder="+91 98765 43210" className="w-full px-3 py-2 bg-[#F7F0E3] border border-[#30221B]/20 text-xs font-mono" />
          </div>
          <div>
            <label className="block text-xs text-[#6A584E] mb-1">Assigned Role</label>
            <select value={empRole} onChange={(e) => handleRoleChange(e.target.value as StaffRole['role'])} className="w-full px-3 py-2 bg-[#F7F0E3] border border-[#30221B]/20 text-xs capitalize">
              {allowedRoles.map((r) => (
                <option key={r} value={r}>{r}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs text-[#6A584E] mb-1">Branch</label>
            <select
              value={scope === 'owner' ? empBranch : branchFilterId}
              disabled={scope !== 'owner'}
              onChange={(e) => setEmpBranch(e.target.value)}
              className="w-full px-3 py-2 bg-[#F7F0E3] border border-[#30221B]/20 text-xs disabled:opacity-70"
            >
              {branches.map((b) => (
                <option key={b.id} value={b.id}>{b.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs text-[#6A584E] mb-1">Work Shift</label>
            <select value={empShift} onChange={(e) => setEmpShift(e.target.value as WorkShift)} className="w-full px-3 py-2 bg-[#F7F0E3] border border-[#30221B]/20 text-xs">
              {SHIFTS.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <p className="text-xs text-[#6A584E] mb-2">Module Permissions</p>
          <div className="flex flex-wrap gap-2">
            {ALL_PERMISSIONS.map((perm) => {
              const checked = empPerms.includes(perm.id);
              return (
                <label
                  key={perm.id}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] border cursor-pointer ${
                    checked ? 'bg-[#16382D] text-white border-[#16382D]' : 'bg-white text-[#30221B] border-[#30221B]/20'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => togglePermission(perm.id)}
                    className="sr-only"
                  />
                  {perm.label}
                </label>
              );
            })}
          </div>
        </div>

        <button
          type="button"
          disabled={saving}
          onClick={handleSaveEmployee}
          className="px-5 py-2.5 bg-[#16382D] text-white text-xs font-medium cursor-pointer disabled:opacity-50"
        >
          {saving ? 'Saving...' : editingInviteId ? 'Update Employee' : 'Save & Invite Employee'}
        </button>
      </div>

      {/* Staff Directory & Attendance */}
      <div className="bg-white border border-[#30221B]/12 overflow-x-auto">
        <div className="px-5 py-4 border-b border-[#30221B]/10 flex items-center justify-between">
          <h3 className="font-display text-xl font-semibold text-[#16382D]">
            Staff Directory ({invites.length})
          </h3>
          <span className="text-xs text-[#6A584E]">Today: {today}</span>
        </div>
        {loading ? (
          <p className="p-6 text-xs text-[#6A584E]">Loading staff directory...</p>
        ) : invites.length === 0 ? (
          <p className="p-8 text-xs text-[#6A584E] text-center">
            No employees invited yet. Add your kitchen, waiter, cashier, or branch admin team above.
          </p>
        ) : (
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-[#30221B]/12 text-[#6A584E] text-left bg-[#F7F0E3]/40">
                <th className="px-4 py-3">Employee</th>
                <th className="px-4 py-3">Role / Branch</th>
                <th className="px-4 py-3">Shift</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Attendance</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {invites.map((inv) => {
                const branchLabel = branches.find((b) => b.id === inv.branchId)?.name || inv.branchId;
                const todayRec = attendance.find((a) => a.employeeKey === inv.id && a.date === today);
                return (
                  <tr key={inv.id} className="border-b border-[#30221B]/8">
                    <td className="px-4 py-3">
                      <p className="font-semibold text-[#16382D]">{inv.name}</p>
                      <p className="text-[#6A584E]">{inv.email}</p>
                      {inv.mobile && <p className="font-mono text-[11px] text-[#6A584E]">{inv.mobile}</p>}
                    </td>
                    <td className="px-4 py-3">
                      <span className="capitalize font-medium text-[#30221B]">{inv.role}</span>
                      <span className="block text-[11px] text-[#6A584E]">{branchLabel}</span>
                    </td>
                    <td className="px-4 py-3">{inv.shift}</td>
                    <td className="px-4 py-3">
                      <span className={`inline-flex items-center gap-1 font-medium ${inv.active ? 'text-[#16382D]' : 'text-[#7A2021]'}`}>
                        <CheckCircle2 className="w-3 h-3" />
                        {!inv.active ? 'Deactivated' : inv.claimedByUid ? 'Active' : 'Invited'}
                      </span>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      {todayRec ? (
                        <div className="flex items-center gap-2">
                          <span className="capitalize text-[#16382D] font-medium">{todayRec.status}</span>
                          {!todayRec.checkOutAt ? (
                            <button type="button" onClick={() => handleCheckOut(todayRec)} className="px-2 py-0.5 border border-[#16382D] text-[#16382D] text-[10px] cursor-pointer">
                              Check Out
                            </button>
                          ) : (
                            <span className="text-[10px] text-[#6A584E]">Done</span>
                          )}
                        </div>
                      ) : (
                        <div className="flex gap-1">
                          <button type="button" onClick={() => handleCheckIn(inv, 'present')} className="px-2 py-0.5 bg-[#16382D] text-white text-[10px] cursor-pointer">Present</button>
                          <button type="button" onClick={() => handleCheckIn(inv, 'late')} className="px-2 py-0.5 border border-[#C69A55] text-[#30221B] text-[10px] cursor-pointer">Late</button>
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap space-x-1.5">
                      <button type="button" onClick={() => handleToggleInviteActive(inv)} className={`px-2 py-1 border text-[11px] cursor-pointer ${inv.active ? 'border-[#7A2021]/40 text-[#7A2021]' : 'border-[#16382D] text-[#16382D]'}`}>
                        {inv.active ? 'Deactivate' : 'Activate'}
                      </button>
                      <button type="button" aria-label={`Edit ${inv.name}`} onClick={() => handleStartEdit(inv)} className="p-1 text-[#16382D] hover:bg-[#EFE5D3] cursor-pointer align-middle">
                        <Pencil className="w-3.5 h-3.5 inline" />
                      </button>
                      {isOwner && (
                        <button type="button" aria-label={`Remove ${inv.name}`} onClick={() => handleDeleteInvite(inv)} className="p-1 text-[#7A2021] hover:bg-[#FDF2F2] cursor-pointer align-middle">
                          <Trash2 className="w-3.5 h-3.5 inline" />
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {/* Recent Attendance History */}
      {attendance.length > 0 && (
        <div className="bg-white border border-[#30221B]/12 p-5">
          <div className="flex items-center gap-2 text-[#16382D] mb-3">
            <Clock className="w-4 h-4 text-[#C69A55]" />
            <h3 className="font-display text-xl font-semibold">Recent Attendance Log</h3>
          </div>
          <div className="space-y-1.5 text-xs font-mono">
            {attendance.slice(0, 15).map((a) => (
              <div key={a.id} className="flex flex-wrap justify-between gap-2 pb-1.5 border-b border-[#30221B]/8">
                <span className="font-sans">
                  {a.employeeName} · <span className="capitalize text-[#6A584E]">{a.shift} · {a.status}</span>
                </span>
                <span className="text-[#6A584E]">
                  {a.date} · In {new Date(a.checkInAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  {a.checkOutAt ? ` · Out ${new Date(a.checkOutAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : ''}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
