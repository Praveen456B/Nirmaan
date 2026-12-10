import { FormEvent, useCallback, useEffect, useState } from 'react';
import { ClipboardList, Link2, Plus, Shield, ShieldCheck, Unlink } from 'lucide-react';
import { apiFetch } from '../lib/api.ts';
import {
  validateAdminGrantInput,
  validateRegistryInput,
  type AdminGrantFieldErrors,
  type AdminGrantFields,
  type RegistryFieldErrors,
  type RegistryRegistrationFields,
} from '../lib/validation.ts';
import type {
  AdminGrantRecord,
  AdminUsersResponse,
  AppRole,
  AuditLogEntry,
  RegistryMember,
} from '../types.ts';

interface UserManagementViewProps {
  currentUserUid: string;
  onRefreshGlobal: () => void;
}

export function UserManagementView({
  currentUserUid,
  onRefreshGlobal,
}: UserManagementViewProps) {
  const [data, setData] = useState<AdminUsersResponse | null>(null);
  const [adminGrants, setAdminGrants] = useState<AdminGrantRecord[]>([]);
  const [registryMembers, setRegistryMembers] = useState<RegistryMember[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [busyUid, setBusyUid] = useState<string | null>(null);
  const [busyGrantId, setBusyGrantId] = useState<number | null>(null);
  const [busyRegistryId, setBusyRegistryId] = useState<number | null>(null);
  const [selectedBeneficiaryByUid, setSelectedBeneficiaryByUid] = useState<
    Record<string, string>
  >({});

  // Grant Admin Access form state
  const [showAddAdmin, setShowAddAdmin] = useState(false);
  const [adminFullName, setAdminFullName] = useState('');
  const [adminEmail, setAdminEmail] = useState('');
  const [adminDesignation, setAdminDesignation] = useState('Platform Administrator');
  const [adminFieldErrors, setAdminFieldErrors] = useState<AdminGrantFieldErrors>({});
  const [savingAdmin, setSavingAdmin] = useState(false);

  // Add Registry User form state
  const [showAddRegistry, setShowAddRegistry] = useState(false);
  const [regFullName, setRegFullName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regDistrict, setRegDistrict] = useState('Hyderabad');
  const [regState, setRegState] = useState('Telangana');
  const [regCenter, setRegCenter] = useState('Nirmaan Hyderabad Hub');
  const [regDesignation, setRegDesignation] = useState('Registry Officer');
  const [regFieldErrors, setRegFieldErrors] = useState<RegistryFieldErrors>({});
  const [savingRegistry, setSavingRegistry] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [usersRes, adminsRes, registryRes, logsRes] = await Promise.all([
        apiFetch<AdminUsersResponse>('/api/admin/users'),
        apiFetch<AdminGrantRecord[]>('/api/admin/admins'),
        apiFetch<RegistryMember[]>('/api/admin/registry'),
        apiFetch<AuditLogEntry[]>('/api/admin/audit-logs?limit=25'),
      ]);
      setData(usersRes);
      setAdminGrants(adminsRes);
      setRegistryMembers(registryRes);
      setAuditLogs(logsRes);
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : 'Unable to load user accounts.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const clearAdminFieldError = (field: keyof AdminGrantFields) => {
    setAdminFieldErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  };

  const adminInputClass = (field: keyof AdminGrantFields, extra = '') =>
    `w-full px-3 py-2 text-xs border rounded-lg bg-white focus:outline-none ${
      adminFieldErrors[field]
        ? 'border-red-500 bg-red-50/40 focus:border-red-600'
        : 'border-[#C2D2E6] focus:border-[#184078]'
    } ${extra}`.trim();

  const handleGrantAdmin = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setStatusMsg(null);

    const validation = validateAdminGrantInput({
      fullName: adminFullName,
      email: adminEmail,
      designation: adminDesignation,
    });

    if (!validation.valid) {
      setAdminFieldErrors(validation.errors);
      setError('Please fix the highlighted Administrator details before submitting.');
      return;
    }

    setAdminFieldErrors({});
    setSavingAdmin(true);
    try {
      const granted = await apiFetch<AdminGrantRecord>('/api/admin/admins', {
        method: 'POST',
        body: JSON.stringify(validation.sanitized),
      });
      setStatusMsg(
        granted.status === 'Active'
          ? `Upgraded ${granted.fullName} (${granted.email}) to active ADMIN access.`
          : `Pre-authorized ADMIN access for ${granted.fullName} (${granted.email}). They can now sign in directly through the Admin portal.`
      );
      setAdminFullName('');
      setAdminEmail('');
      setShowAddAdmin(false);
      await loadData();
      onRefreshGlobal();
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : 'Failed to grant admin access.'
      );
    } finally {
      setSavingAdmin(false);
    }
  };

  const handleRevokeAdminGrant = async (grantId: number) => {
    setBusyGrantId(grantId);
    setError(null);
    setStatusMsg(null);
    try {
      await apiFetch(`/api/admin/admins/${grantId}/revoke`, {
        method: 'PATCH',
      });
      setStatusMsg('Revoked ADMIN access grant.');
      await loadData();
      onRefreshGlobal();
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : 'Failed to revoke admin access.'
      );
    } finally {
      setBusyGrantId(null);
    }
  };

  const clearRegFieldError = (field: keyof RegistryRegistrationFields) => {
    setRegFieldErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  };

  const regInputClass = (field: keyof RegistryRegistrationFields, extra = '') =>
    `w-full px-3 py-2 text-xs border rounded-lg bg-white focus:outline-none ${
      regFieldErrors[field]
        ? 'border-red-500 bg-red-50/40 focus:border-red-600'
        : 'border-[#C2D2E6] focus:border-[#184078]'
    } ${extra}`.trim();

  const handleAddRegistry = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setStatusMsg(null);

    const validation = validateRegistryInput({
      fullName: regFullName,
      email: regEmail,
      phone: regPhone,
      district: regDistrict,
      state: regState,
      centerName: regCenter,
      designation: regDesignation,
    });

    if (!validation.valid) {
      setRegFieldErrors(validation.errors);
      setError('Please fix the highlighted Registry details before submitting.');
      return;
    }

    setRegFieldErrors({});
    setSavingRegistry(true);
    try {
      const created = await apiFetch<RegistryMember>('/api/admin/registry', {
        method: 'POST',
        body: JSON.stringify(validation.sanitized),
      });
      setStatusMsg(
        `Added ${created.fullName} (${created.registryCode}) to the registry table. They can now sign in via the Registry portal using ${created.email}.`
      );
      setRegFullName('');
      setRegEmail('');
      setRegPhone('');
      setShowAddRegistry(false);
      await loadData();
      onRefreshGlobal();
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : 'Failed to add registry member.'
      );
    } finally {
      setSavingRegistry(false);
    }
  };

  const handleRegistryStatusChange = async (
    registryId: number,
    status: 'Active' | 'Suspended'
  ) => {
    setBusyRegistryId(registryId);
    setError(null);
    setStatusMsg(null);
    try {
      await apiFetch(`/api/admin/registry/${registryId}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      setStatusMsg(`Updated registry member status to ${status}.`);
      await loadData();
      onRefreshGlobal();
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : 'Failed to update registry status.'
      );
    } finally {
      setBusyRegistryId(null);
    }
  };

  const handleRoleChange = async (
    uid: string,
    role: AppRole,
    accountStatus: 'Active' | 'Suspended'
  ) => {
    setBusyUid(uid);
    setError(null);
    setStatusMsg(null);
    try {
      await apiFetch(`/api/admin/users/${encodeURIComponent(uid)}/role`, {
        method: 'PATCH',
        body: JSON.stringify({ role, accountStatus }),
      });
      setStatusMsg(`Updated account access to ${role} (${accountStatus}).`);
      await loadData();
      onRefreshGlobal();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to update role.');
    } finally {
      setBusyUid(null);
    }
  };

  const handleLinkBeneficiary = async (uid: string) => {
    const beneficiaryId = Number(selectedBeneficiaryByUid[uid]);
    if (!beneficiaryId) return;
    setBusyUid(uid);
    setError(null);
    setStatusMsg(null);
    try {
      await apiFetch(`/api/admin/beneficiaries/${beneficiaryId}/link-user`, {
        method: 'PATCH',
        body: JSON.stringify({ uid }),
      });
      setStatusMsg('Beneficiary record linked to user account.');
      await loadData();
      onRefreshGlobal();
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : 'Failed to link beneficiary.'
      );
    } finally {
      setBusyUid(null);
    }
  };

  const handleUnlinkBeneficiary = async (
    uid: string,
    beneficiaryId: number
  ) => {
    setBusyUid(uid);
    setError(null);
    setStatusMsg(null);
    try {
      await apiFetch(`/api/admin/beneficiaries/${beneficiaryId}/link-user`, {
        method: 'PATCH',
        body: JSON.stringify({ uid: null }),
      });
      setStatusMsg('Unlinked beneficiary record from user account.');
      await loadData();
      onRefreshGlobal();
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : 'Failed to unlink beneficiary.'
      );
    } finally {
      setBusyUid(null);
    }
  };

  return (
    <div className="space-y-6">
      {error && (
        <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-xl px-4 py-3">
          {error}
        </div>
      )}
      {statusMsg && (
        <div className="text-sm text-[#184078] bg-[#E6F7FD] border border-[#B3E4F5] rounded-xl px-4 py-3">
          {statusMsg}
        </div>
      )}

      {/* Administrator Access Provisioning */}
      <div className="bg-white/95 border border-[#D0DCEB] rounded-xl overflow-hidden shadow-xs">
        <div className="px-6 py-4 border-b border-[#D0DCEB] bg-[#F4F8FC] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-semibold text-[#184078] flex items-center gap-2">
              <ShieldCheck
                className="w-4 h-4 text-[#184078]"
                aria-hidden="true"
              />
              <span>Administrator Access Provisioning</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Grant Admin privileges to another team member by Google email. Existing accounts upgrade immediately; new admins activate automatically upon their first verified Google Sign-In through the Admin portal.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowAddAdmin((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#184078] hover:bg-[#12315C] rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{showAddAdmin ? 'Close Form' : 'Grant Admin Access'}</span>
          </button>
        </div>

        {showAddAdmin && (
          <form
            onSubmit={handleGrantAdmin}
            noValidate
            className="p-6 border-b border-[#D0DCEB] bg-[#FAFBFD] space-y-4"
          >
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Full Name *
                </label>
                <input
                  type="text"
                  maxLength={100}
                  value={adminFullName}
                  onChange={(e) => {
                    setAdminFullName(e.target.value);
                    clearAdminFieldError('fullName');
                  }}
                  placeholder="e.g. Priya Sharma"
                  className={adminInputClass('fullName')}
                />
                {adminFieldErrors.fullName && (
                  <p className="text-xs text-red-600 mt-1">
                    {adminFieldErrors.fullName}
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Google Login Email *
                </label>
                <input
                  type="email"
                  maxLength={160}
                  value={adminEmail}
                  onChange={(e) => {
                    setAdminEmail(e.target.value);
                    clearAdminFieldError('email');
                  }}
                  placeholder="admin.colleague@gmail.com"
                  className={adminInputClass('email')}
                />
                {adminFieldErrors.email && (
                  <p className="text-xs text-red-600 mt-1">
                    {adminFieldErrors.email}
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Designation / Role Title
                </label>
                <input
                  type="text"
                  maxLength={80}
                  value={adminDesignation}
                  onChange={(e) => {
                    setAdminDesignation(e.target.value);
                    clearAdminFieldError('designation');
                  }}
                  placeholder="Platform Administrator"
                  className={adminInputClass('designation')}
                />
                {adminFieldErrors.designation && (
                  <p className="text-xs text-red-600 mt-1">
                    {adminFieldErrors.designation}
                  </p>
                )}
              </div>
            </div>

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAddAdmin(false)}
                className="px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-200/70 rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingAdmin}
                className="px-4 py-2 text-xs font-semibold text-white bg-[#184078] hover:bg-[#12315C] disabled:opacity-50 rounded-lg cursor-pointer"
              >
                {savingAdmin ? 'Granting Access...' : 'Grant Admin Access'}
              </button>
            </div>
          </form>
        )}

        {adminGrants.length === 0 ? (
          <div className="p-6 text-xs text-slate-500">
            No additional admin grants issued yet via this portal. Click <strong>Grant Admin Access</strong> to authorize another administrator by email.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#D0DCEB] text-xs font-medium text-[#2F496B] bg-[#EDF3FA]">
                  <th className="py-2.5 px-4">Administrator</th>
                  <th className="py-2.5 px-4">Google Email</th>
                  <th className="py-2.5 px-4">Designation</th>
                  <th className="py-2.5 px-4">Grant Status</th>
                  <th className="py-2.5 px-4">Granted By</th>
                  <th className="py-2.5 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2EAF4] text-xs">
                {adminGrants.map((g) => {
                  const isSelf = g.firebaseUid === currentUserUid;
                  return (
                    <tr key={g.id} className="hover:bg-[#F2F7FD]">
                      <td className="py-2.5 px-4 font-semibold text-slate-900">
                        {g.fullName}
                      </td>
                      <td className="py-2.5 px-4 font-mono text-slate-700">
                        {g.email}
                      </td>
                      <td className="py-2.5 px-4 text-slate-600">
                        {g.designation || '—'}
                      </td>
                      <td className="py-2.5 px-4">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                            g.status === 'Active'
                              ? 'bg-emerald-100 text-[#2D6E2D]'
                              : g.status === 'Pending Sign-In'
                              ? 'bg-amber-100 text-amber-900'
                              : 'bg-slate-200 text-slate-600'
                          }`}
                        >
                          {g.status}
                        </span>
                      </td>
                      <td className="py-2.5 px-4 text-slate-500">
                        {g.grantedByEmail}
                      </td>
                      <td className="py-2.5 px-4 text-right">
                        {g.status !== 'Revoked' && !isSelf ? (
                          <button
                            type="button"
                            disabled={busyGrantId === g.id}
                            onClick={() => handleRevokeAdminGrant(g.id)}
                            className="px-2.5 py-1 text-[11px] font-semibold text-red-700 bg-red-50 hover:bg-red-100 border border-red-200 rounded cursor-pointer disabled:opacity-50"
                          >
                            {busyGrantId === g.id ? 'Revoking...' : 'Revoke'}
                          </button>
                        ) : (
                          <span className="text-[11px] text-slate-400">
                            {isSelf ? 'Current session' : 'Revoked'}
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Registry Staff Table & Add New Registry Form */}
      <div className="bg-white/95 border border-[#D0DCEB] rounded-xl overflow-hidden shadow-xs">
        <div className="px-6 py-4 border-b border-[#D0DCEB] bg-[#F4F8FC] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-semibold text-[#184078] flex items-center gap-2">
              <ClipboardList
                className="w-4 h-4 text-[#10B0E0]"
                aria-hidden="true"
              />
              <span>Registry Staff Directory</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Add new Registry personnel with their assigned region and Google email; details are stored in the registry table and automatically enable Registry login.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowAddRegistry((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#184078] hover:bg-[#12315C] rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{showAddRegistry ? 'Close Form' : 'Add New Registry'}</span>
          </button>
        </div>

        {showAddRegistry && (
          <form
            onSubmit={handleAddRegistry}
            noValidate
            className="p-6 border-b border-[#D0DCEB] bg-[#FAFBFD] space-y-4"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Full Name *
                </label>
                <input
                  type="text"
                  maxLength={100}
                  value={regFullName}
                  onChange={(e) => {
                    setRegFullName(e.target.value);
                    clearRegFieldError('fullName');
                  }}
                  placeholder="e.g. Meera Krishnan"
                  className={regInputClass('fullName')}
                />
                {regFieldErrors.fullName && (
                  <p className="text-xs text-red-600 mt-1">
                    {regFieldErrors.fullName}
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Google Login Email *
                </label>
                <input
                  type="email"
                  maxLength={160}
                  value={regEmail}
                  onChange={(e) => {
                    setRegEmail(e.target.value);
                    clearRegFieldError('email');
                  }}
                  placeholder="coordinator@gmail.com"
                  className={regInputClass('email')}
                />
                {regFieldErrors.email && (
                  <p className="text-xs text-red-600 mt-1">
                    {regFieldErrors.email}
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Contact Phone
                </label>
                <input
                  type="tel"
                  maxLength={20}
                  value={regPhone}
                  onChange={(e) => {
                    setRegPhone(e.target.value);
                    clearRegFieldError('phone');
                  }}
                  placeholder="+91 98480 11204"
                  className={regInputClass('phone', 'font-mono')}
                />
                {regFieldErrors.phone && (
                  <p className="text-xs text-red-600 mt-1">
                    {regFieldErrors.phone}
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Assigned District *
                </label>
                <input
                  type="text"
                  maxLength={80}
                  value={regDistrict}
                  onChange={(e) => {
                    setRegDistrict(e.target.value);
                    clearRegFieldError('district');
                  }}
                  className={regInputClass('district')}
                />
                {regFieldErrors.district && (
                  <p className="text-xs text-red-600 mt-1">
                    {regFieldErrors.district}
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  State *
                </label>
                <input
                  type="text"
                  maxLength={80}
                  value={regState}
                  onChange={(e) => {
                    setRegState(e.target.value);
                    clearRegFieldError('state');
                  }}
                  className={regInputClass('state')}
                />
                {regFieldErrors.state && (
                  <p className="text-xs text-red-600 mt-1">
                    {regFieldErrors.state}
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Center / Office Name *
                </label>
                <input
                  type="text"
                  maxLength={120}
                  value={regCenter}
                  onChange={(e) => {
                    setRegCenter(e.target.value);
                    clearRegFieldError('centerName');
                  }}
                  className={regInputClass('centerName')}
                />
                {regFieldErrors.centerName && (
                  <p className="text-xs text-red-600 mt-1">
                    {regFieldErrors.centerName}
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Designation
                </label>
                <input
                  type="text"
                  maxLength={80}
                  value={regDesignation}
                  onChange={(e) => {
                    setRegDesignation(e.target.value);
                    clearRegFieldError('designation');
                  }}
                  placeholder="Field Coordinator"
                  className={regInputClass('designation')}
                />
                {regFieldErrors.designation && (
                  <p className="text-xs text-red-600 mt-1">
                    {regFieldErrors.designation}
                  </p>
                )}
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowAddRegistry(false)}
                className="px-3 py-1.5 text-xs text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingRegistry}
                className="px-4 py-1.5 text-xs font-semibold text-white bg-[#184078] hover:bg-[#12315C] disabled:opacity-50 rounded-lg cursor-pointer"
              >
                {savingRegistry ? 'Saving...' : 'Save Registry Member'}
              </button>
            </div>
          </form>
        )}

        {loading ? (
          <div className="p-6 space-y-3">
            <div className="h-12 bg-slate-100 rounded-lg animate-pulse" />
          </div>
        ) : registryMembers.length === 0 ? (
          <div className="p-6 text-xs text-slate-500">
            No registry staff records saved in the registry table yet. Click <strong>Add New Registry</strong> to create one.
          </div>
        ) : (
          <>
            <div className="md:hidden divide-y divide-[#E2EAF4]">
              {registryMembers.map((rm) => (
                <div key={rm.id} className="p-4 space-y-2.5 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-semibold text-sm text-slate-900">{rm.fullName}</p>
                      <p className="font-mono text-[11px] text-slate-500">
                        {rm.registryCode} · {rm.designation || 'Registry Staff'}
                      </p>
                    </div>
                    {rm.firebaseUid ? (
                      <span className="px-2 py-0.5 text-[10px] font-medium bg-[#E3F5E3] text-[#2D6E2D] rounded shrink-0">
                        Linked
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 text-[10px] font-medium bg-[#FEF3D1] text-[#8C6100] rounded shrink-0">
                        Awaiting Sign-In
                      </span>
                    )}
                  </div>
                  <div className="text-slate-600 space-y-0.5">
                    <p className="break-all">{rm.email}</p>
                    {rm.phone && <p className="font-mono">{rm.phone}</p>}
                    <p>
                      {rm.district}, {rm.state} · {rm.centerName}
                    </p>
                  </div>
                  <div className="pt-1">
                    <select
                      aria-label={`Registry status for ${rm.email}`}
                      value={rm.status}
                      disabled={busyRegistryId === rm.id}
                      onChange={(e) =>
                        handleRegistryStatusChange(
                          rm.id,
                          e.target.value as 'Active' | 'Suspended'
                        )
                      }
                      className="w-full px-3 py-2 text-xs font-medium border border-[#C2D2E6] rounded-md bg-white text-[#184078]"
                    >
                      <option value="Active">Active</option>
                      <option value="Suspended">Suspended</option>
                    </select>
                  </div>
                </div>
              ))}
            </div>

            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[#D0DCEB] bg-[#EDF3FA] text-[#2F496B] font-medium">
                    <th className="py-3 px-4">Registry Code</th>
                    <th className="py-3 px-4">Name &amp; Designation</th>
                    <th className="py-3 px-4">Email &amp; Phone</th>
                    <th className="py-3 px-4">District &amp; Center</th>
                    <th className="py-3 px-4">Login Status</th>
                    <th className="py-3 px-4">Access</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2EAF4]">
                  {registryMembers.map((rm) => (
                    <tr key={rm.id} className="hover:bg-[#F2F7FD]">
                      <td className="py-3 px-4 font-mono text-slate-600 whitespace-nowrap">
                        {rm.registryCode}
                      </td>
                      <td className="py-3 px-4">
                        <p className="font-semibold text-slate-900">{rm.fullName}</p>
                        <p className="text-slate-500">
                          {rm.designation || 'Registry Staff'}
                        </p>
                      </td>
                      <td className="py-3 px-4">
                        <p className="text-slate-800">{rm.email}</p>
                        {rm.phone && (
                          <p className="font-mono text-slate-500">{rm.phone}</p>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <p className="text-slate-800">
                          {rm.district}, {rm.state}
                        </p>
                        <p className="text-slate-500">{rm.centerName}</p>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        {rm.firebaseUid ? (
                          <span className="px-2 py-0.5 text-[11px] font-medium bg-[#E3F5E3] text-[#2D6E2D] rounded">
                            Signed In &amp; Linked
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 text-[11px] font-medium bg-[#FEF3D1] text-[#8C6100] rounded">
                            Awaiting First Sign-In
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <select
                          aria-label={`Registry status for ${rm.email}`}
                          value={rm.status}
                          disabled={busyRegistryId === rm.id}
                          onChange={(e) =>
                            handleRegistryStatusChange(
                              rm.id,
                              e.target.value as 'Active' | 'Suspended'
                            )
                          }
                          className="px-2.5 py-1.5 text-xs font-medium border border-[#C2D2E6] rounded-md bg-white text-[#184078]"
                        >
                          <option value="Active">Active</option>
                          <option value="Suspended">Suspended</option>
                        </select>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      {/* Existing User Roles & Beneficiary Mapping */}
      <div className="bg-white/95 border border-[#D0DCEB] rounded-xl overflow-hidden shadow-xs">
        <div className="px-6 py-4 border-b border-[#D0DCEB] bg-[#F4F8FC] flex items-center justify-between">
          <div>
            <h2 className="font-display text-base font-semibold text-[#184078] flex items-center gap-2">
              <Shield className="w-4 h-4 text-[#10B0E0]" aria-hidden="true" />
              <span>User Roles &amp; Beneficiary Account Mapping</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Assign ADMIN, REGISTRY, or BENEFICIARY access and link verified Firebase accounts to Nirmaan beneficiary profiles.
            </p>
          </div>
          <span className="text-xs font-mono text-slate-600 tabular-nums">
            {data?.users.length ?? 0} accounts
          </span>
        </div>

        {loading || !data ? (
          <div className="p-6 space-y-3">
            {[1, 2, 3].map((i) => (
              <div
                key={i}
                className="h-14 bg-slate-100 rounded-lg animate-pulse"
              />
            ))}
          </div>
        ) : (
          <>
            <div className="md:hidden divide-y divide-[#E2EAF4]">
              {data.users.map((u) => {
                const isSelf = u.uid === currentUserUid;
                return (
                  <div key={u.uid} className="p-4 space-y-3 text-xs">
                    <div>
                      <p className="font-semibold text-sm text-slate-900">
                        {u.name || u.email}
                        {isSelf && (
                          <span className="ml-2 text-[10px] font-mono bg-[#E6F7FD] text-[#184078] border border-[#B3E4F5] px-1.5 py-0.5 rounded">
                            YOU
                          </span>
                        )}
                      </p>
                      <p className="text-slate-500 break-all">{u.email}</p>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <select
                        aria-label={`Role for ${u.email}`}
                        value={u.role}
                        disabled={busyUid === u.uid}
                        onChange={(e) =>
                          handleRoleChange(
                            u.uid,
                            e.target.value as AppRole,
                            u.accountStatus
                          )
                        }
                        className="w-full px-2.5 py-2 text-xs font-medium border border-[#C2D2E6] rounded-md bg-white text-[#184078]"
                      >
                        <option value="ADMIN">ADMIN</option>
                        <option value="REGISTRY">REGISTRY</option>
                        <option value="BENEFICIARY">BENEFICIARY</option>
                      </select>

                      <select
                        aria-label={`Account status for ${u.email}`}
                        value={u.accountStatus}
                        disabled={busyUid === u.uid}
                        onChange={(e) =>
                          handleRoleChange(
                            u.uid,
                            u.role,
                            e.target.value as 'Active' | 'Suspended'
                          )
                        }
                        className="w-full px-2.5 py-2 text-xs font-medium border border-[#C2D2E6] rounded-md bg-white text-[#184078]"
                      >
                        <option value="Active">Active</option>
                        <option value="Suspended">Suspended</option>
                      </select>
                    </div>

                    {u.linkedBeneficiary ? (
                      <div className="flex flex-wrap items-center justify-between gap-2 bg-[#F4F8FC] border border-[#D0DCEB] rounded-lg p-2.5">
                        <div>
                          <span className="font-mono text-slate-700 mr-1.5">
                            {u.linkedBeneficiary.nirmaanId}
                          </span>
                          <span className="font-medium text-slate-900">
                            {u.linkedBeneficiary.fullName}
                          </span>
                        </div>
                        <button
                          type="button"
                          disabled={busyUid === u.uid}
                          onClick={() =>
                            handleUnlinkBeneficiary(
                              u.uid,
                              u.linkedBeneficiary!.id
                            )
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] text-red-700 border border-red-200 bg-white hover:bg-red-50 rounded cursor-pointer"
                        >
                          <Unlink className="w-3 h-3" aria-hidden="true" />
                          <span>Unlink</span>
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-center gap-2">
                        <select
                          aria-label={`Select beneficiary to link to ${u.email}`}
                          value={selectedBeneficiaryByUid[u.uid] || ''}
                          onChange={(e) =>
                            setSelectedBeneficiaryByUid((prev) => ({
                              ...prev,
                              [u.uid]: e.target.value,
                            }))
                          }
                          className="flex-1 min-w-0 px-2.5 py-2 text-xs border border-[#C2D2E6] rounded-md bg-white"
                        >
                          <option value="">Select beneficiary...</option>
                          {data.unlinkedBeneficiaries.map((b) => (
                            <option key={b.id} value={b.id}>
                              {b.nirmaanId} — {b.fullName} ({b.district})
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          disabled={
                            busyUid === u.uid ||
                            !selectedBeneficiaryByUid[u.uid]
                          }
                          onClick={() => handleLinkBeneficiary(u.uid)}
                          className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium text-white bg-[#184078] hover:bg-[#12315C] disabled:opacity-45 rounded cursor-pointer shrink-0"
                        >
                          <Link2 className="w-3 h-3" aria-hidden="true" />
                          <span>Link</span>
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[#D0DCEB] bg-[#EDF3FA] text-[#2F496B] font-medium">
                    <th className="py-3 px-4">User Account</th>
                    <th className="py-3 px-4">Role</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4">Linked Beneficiary Record</th>
                    <th className="py-3 px-4">Last Assigned</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2EAF4]">
                  {data.users.map((u) => {
                    const isSelf = u.uid === currentUserUid;
                    return (
                      <tr key={u.uid} className="hover:bg-[#F2F7FD]">
                        <td className="py-3 px-4">
                          <p className="font-semibold text-slate-900">
                            {u.name || u.email}
                            {isSelf && (
                              <span className="ml-2 text-[10px] font-mono bg-[#E6F7FD] text-[#184078] border border-[#B3E4F5] px-1.5 py-0.5 rounded">
                                YOU
                              </span>
                            )}
                          </p>
                          <p className="text-slate-500">{u.email}</p>
                        </td>
                        <td className="py-3 px-4">
                          <select
                            aria-label={`Role for ${u.email}`}
                            value={u.role}
                            disabled={busyUid === u.uid}
                            onChange={(e) =>
                              handleRoleChange(
                                u.uid,
                                e.target.value as AppRole,
                                u.accountStatus
                              )
                            }
                            className="px-2.5 py-1.5 text-xs font-medium border border-[#C2D2E6] rounded-md bg-white text-[#184078]"
                          >
                            <option value="ADMIN">ADMIN</option>
                            <option value="REGISTRY">REGISTRY</option>
                            <option value="BENEFICIARY">BENEFICIARY</option>
                          </select>
                        </td>
                        <td className="py-3 px-4">
                          <select
                            aria-label={`Account status for ${u.email}`}
                            value={u.accountStatus}
                            disabled={busyUid === u.uid}
                            onChange={(e) =>
                              handleRoleChange(
                                u.uid,
                                u.role,
                                e.target.value as 'Active' | 'Suspended'
                              )
                            }
                            className="px-2.5 py-1.5 text-xs font-medium border border-[#C2D2E6] rounded-md bg-white text-[#184078]"
                          >
                            <option value="Active">Active</option>
                            <option value="Suspended">Suspended</option>
                          </select>
                        </td>
                        <td className="py-3 px-4">
                          {u.linkedBeneficiary ? (
                            <div className="flex items-center gap-2">
                              <span className="font-mono text-slate-700">
                                {u.linkedBeneficiary.nirmaanId}
                              </span>
                              <span className="text-slate-900 font-medium">
                                {u.linkedBeneficiary.fullName}
                              </span>
                              <button
                                type="button"
                                disabled={busyUid === u.uid}
                                onClick={() =>
                                  handleUnlinkBeneficiary(
                                    u.uid,
                                    u.linkedBeneficiary!.id
                                  )
                                }
                                className="inline-flex items-center gap-1 px-2 py-1 text-[11px] text-red-700 border border-red-200 hover:bg-red-50 rounded cursor-pointer"
                              >
                                <Unlink className="w-3 h-3" aria-hidden="true" />
                                <span>Unlink</span>
                              </button>
                            </div>
                          ) : (
                            <div className="flex items-center gap-2">
                              <select
                                aria-label={`Select beneficiary to link to ${u.email}`}
                                value={selectedBeneficiaryByUid[u.uid] || ''}
                                onChange={(e) =>
                                  setSelectedBeneficiaryByUid((prev) => ({
                                    ...prev,
                                    [u.uid]: e.target.value,
                                  }))
                                }
                                className="px-2 py-1 text-xs border border-[#C2D2E6] rounded-md bg-white max-w-[220px]"
                              >
                                <option value="">Select beneficiary...</option>
                                {data.unlinkedBeneficiaries.map((b) => (
                                  <option key={b.id} value={b.id}>
                                    {b.nirmaanId} — {b.fullName} ({b.district})
                                  </option>
                                ))}
                              </select>
                              <button
                                type="button"
                                disabled={
                                  busyUid === u.uid ||
                                  !selectedBeneficiaryByUid[u.uid]
                                }
                                onClick={() => handleLinkBeneficiary(u.uid)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-white bg-[#184078] hover:bg-[#12315C] disabled:opacity-45 rounded cursor-pointer"
                              >
                                <Link2 className="w-3 h-3" aria-hidden="true" />
                                <span>Link</span>
                              </button>
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4 text-slate-500">
                          {u.roleAssignedBy || 'Default'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      {/* Security & Lifecycle Audit Log */}
      <div className="bg-white/95 border border-[#D0DCEB] rounded-xl overflow-hidden shadow-xs">
        <div className="px-6 py-4 border-b border-[#D0DCEB] bg-[#F4F8FC]">
          <h3 className="font-display text-sm font-semibold text-[#184078]">
            Administrative Audit Trail
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Recent role updates, registry additions, account linkings, registrations, enrollments, and transition approvals
          </p>
        </div>
        {auditLogs.length === 0 ? (
          <div className="p-6 text-xs text-slate-500">
            No administrative audit records yet.
          </div>
        ) : (
          <div className="divide-y divide-[#E2EAF4]">
            {auditLogs.map((log) => (
              <div
                key={log.id}
                className="px-6 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
              >
                <div>
                  <span className="font-mono font-semibold text-[#184078] mr-2">
                    {log.action}
                  </span>
                  <span className="text-slate-700">{log.details}</span>
                </div>
                <div className="text-slate-500 shrink-0">
                  {log.actorEmail} ({log.actorRole})
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
