import { useEffect, useState, FormEvent } from 'react';
import {
  ArrowRight,
  Calendar,
  Check,
  ExternalLink,
  FileText,
  HeartHandshake,
  MapPin,
  Plus,
  ShieldCheck,
  User,
  X,
} from 'lucide-react';
import { apiFetch } from '../lib/api.ts';
import { isValidEmail, validateOptionalDonorName } from '../lib/validation.ts';
import { getDistrictsForState, INDIA_STATES } from '../lib/indiaLocations.ts';
import type { BeneficiaryDetail, EnrollmentRecord, Program } from '../types.ts';
import { StatusText } from './StatusText.tsx';

interface BeneficiaryDossierModalProps {
  beneficiaryId: number;
  programs: Program[];
  onClose: () => void;
  onUpdated: () => void;
  readOnly?: boolean;
}

export function BeneficiaryDossierModal({
  beneficiaryId,
  programs,
  onClose,
  onUpdated,
  readOnly = false,
}: BeneficiaryDossierModalProps) {
  const [detail, setDetail] = useState<BeneficiaryDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Edit enrollment outcome state
  const [editingEnrollment, setEditingEnrollment] =
    useState<EnrollmentRecord | null>(null);
  const [editStatus, setEditStatus] = useState('Exited - Ready for Next');
  const [editScore, setEditScore] = useState('');
  const [editExitDate, setEditExitDate] = useState(
    new Date().toISOString().slice(0, 10)
  );
  const [editSummary, setEditSummary] = useState('');
  const [savingOutcome, setSavingOutcome] = useState(false);

  // Add new enrollment form
  const [showEnrollForm, setShowEnrollForm] = useState(false);
  const [newProgramId, setNewProgramId] = useState<number>(programs[0]?.id || 1);
  const [newCohort, setNewCohort] = useState('2026 Q4 Cohort');
  const [newCenter, setNewCenter] = useState('');
  const [newStatus, setNewStatus] = useState('Active');
  const [savingEnroll, setSavingEnroll] = useState(false);

  // Add lifecycle note
  const [eventType, setEventType] = useState('Counseling');
  const [eventTitle, setEventTitle] = useState('');
  const [eventNotes, setEventNotes] = useState('');
  const [savingEvent, setSavingEvent] = useState(false);

  // Admin profile edit & registration approval
  const [editingProfile, setEditingProfile] = useState(false);
  const [profileFullName, setProfileFullName] = useState('');
  const [profileDistrict, setProfileDistrict] = useState('');
  const [profileState, setProfileState] = useState('');
  const [profileEducation, setProfileEducation] = useState('');
  const [profilePhone, setProfilePhone] = useState('');
  const [profileEmail, setProfileEmail] = useState('');
  const [profileDonorName, setProfileDonorName] = useState('');
  const [profileStatus, setProfileStatus] = useState('Active');
  const [savingProfile, setSavingProfile] = useState(false);
  const [approvalDonorName, setApprovalDonorName] = useState('');
  const [approvingReg, setApprovingReg] = useState(false);
  const [showRejectBox, setShowRejectBox] = useState(false);
  const [rejectReason, setRejectReason] = useState('');
  const [rejectingReg, setRejectingReg] = useState(false);

  const loadDetail = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiFetch<BeneficiaryDetail>(
        `/api/beneficiaries/${beneficiaryId}`
      );
      setDetail(data);
      setNewCenter(`Nirmaan ${data.district} Center`);
      setProfileFullName(data.fullName);
      setProfileDistrict(data.district);
      setProfileState(data.state);
      setProfileEducation(data.educationLevel);
      setProfilePhone(data.phone || '');
      setProfileEmail(data.email || '');
      setProfileDonorName(data.donorName || '');
      setApprovalDonorName(data.donorName || '');
      setProfileStatus(data.status);
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : 'Unable to load beneficiary profile.'
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDetail();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [beneficiaryId]);

  const handleOpenEdit = (enr: EnrollmentRecord) => {
    setEditingEnrollment(enr);
    setEditStatus(
      enr.enrollmentStatus === 'Active'
        ? 'Exited - Ready for Next'
        : enr.enrollmentStatus
    );
    setEditScore(enr.assessmentScore ? String(enr.assessmentScore) : '85');
    setEditExitDate(enr.exitDate || new Date().toISOString().slice(0, 10));
    setEditSummary(enr.outcomeSummary || '');
  };

  const handleSaveOutcome = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingEnrollment) return;
    setSavingOutcome(true);
    try {
      await apiFetch(`/api/enrollments/${editingEnrollment.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          enrollmentStatus: editStatus,
          exitDate: editExitDate || null,
          assessmentScore: editScore ? Number(editScore) : null,
          outcomeSummary: editSummary,
        }),
      });
      setEditingEnrollment(null);
      await loadDetail();
      onUpdated();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to update outcome.');
    } finally {
      setSavingOutcome(false);
    }
  };

  const handleAddEnrollment = async (e: FormEvent) => {
    e.preventDefault();
    setSavingEnroll(true);
    try {
      await apiFetch(`/api/beneficiaries/${beneficiaryId}/enrollments`, {
        method: 'POST',
        body: JSON.stringify({
          programId: newProgramId,
          cohort: newCohort,
          centerName: newCenter,
          enrolledDate: new Date().toISOString().slice(0, 10),
          enrollmentStatus: newStatus,
        }),
      });
      setShowEnrollForm(false);
      await loadDetail();
      onUpdated();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to enroll.');
    } finally {
      setSavingEnroll(false);
    }
  };

  const handleTransitionEnroll = async (transitionId: number) => {
    try {
      await apiFetch(`/api/transitions/${transitionId}/action`, {
        method: 'POST',
        body: JSON.stringify({
          action: 'enroll',
          cohort: '2026 Q4 Transition Batch',
          centerName: detail ? `Nirmaan ${detail.district} Center` : 'Nirmaan Center',
        }),
      });
      await loadDetail();
      onUpdated();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to process transition.');
    }
  };

  const handleLogEvent = async (e: FormEvent) => {
    e.preventDefault();
    if (!eventTitle.trim()) return;
    setSavingEvent(true);
    try {
      await apiFetch(`/api/beneficiaries/${beneficiaryId}/events`, {
        method: 'POST',
        body: JSON.stringify({
          eventType,
          title: eventTitle,
          notes: eventNotes,
          eventDate: new Date().toISOString().slice(0, 10),
        }),
      });
      setEventTitle('');
      setEventNotes('');
      await loadDetail();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to record milestone.');
    } finally {
      setSavingEvent(false);
    }
  };

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    const trimmedEmail = profileEmail.trim().toLowerCase();
    if (trimmedEmail && !isValidEmail(trimmedEmail)) {
      setError('Enter a valid email address (e.g. student@gmail.com).');
      return;
    }
    const donorCheck = validateOptionalDonorName(profileDonorName);
    if (!donorCheck.valid) {
      setError(donorCheck.error || 'Enter a valid donor name.');
      return;
    }

    setSavingProfile(true);
    setError(null);
    try {
      await apiFetch(`/api/beneficiaries/${beneficiaryId}`, {
        method: 'PATCH',
        body: JSON.stringify({
          fullName: profileFullName,
          district: profileDistrict,
          state: profileState,
          educationLevel: profileEducation,
          phone: profilePhone || null,
          email: trimmedEmail || null,
          donorName: donorCheck.value,
          status: profileStatus,
        }),
      });
      setEditingProfile(false);
      await loadDetail();
      onUpdated();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to update profile.');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleApproveRegistration = async () => {
    const donorCheck = validateOptionalDonorName(approvalDonorName);
    if (!donorCheck.valid) {
      setError(donorCheck.error || 'Enter a valid donor name.');
      return;
    }

    setApprovingReg(true);
    setError(null);
    try {
      await apiFetch(`/api/beneficiaries/${beneficiaryId}/approve`, {
        method: 'POST',
        body: JSON.stringify({
          donorName: donorCheck.value,
        }),
      });
      await loadDetail();
      onUpdated();
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : 'Failed to approve registration.'
      );
    } finally {
      setApprovingReg(false);
    }
  };

  const handleRejectRegistration = async () => {
    setRejectingReg(true);
    setError(null);
    try {
      await apiFetch(`/api/beneficiaries/${beneficiaryId}/reject`, {
        method: 'POST',
        body: JSON.stringify({
          reason: rejectReason.trim(),
        }),
      });
      setShowRejectBox(false);
      setRejectReason('');
      await loadDetail();
      onUpdated();
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : 'Failed to reject registration.'
      );
    } finally {
      setRejectingReg(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/50 flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Beneficiary Lifecycle Dossier"
    >
      <div className="bg-white border border-slate-200 rounded-t-2xl sm:rounded-xl w-full max-w-4xl max-h-[94dvh] sm:max-h-[92vh] flex flex-col overflow-hidden">
        <div className="flex items-start justify-between gap-3 sm:gap-4 px-4 sm:px-6 py-4 sm:py-5 border-b border-slate-200 bg-slate-50/70 shrink-0">
          {loading || !detail ? (
            <div className="space-y-1.5">
              <div className="h-5 w-48 bg-slate-200 rounded animate-pulse" />
              <div className="h-3.5 w-64 bg-slate-200 rounded animate-pulse" />
            </div>
          ) : (
            <div>
              <div className="flex flex-wrap items-center gap-3">
                <h2 className="font-display text-xl font-bold text-slate-900">
                  {detail.fullName}
                </h2>
                <span className="font-mono text-xs font-medium text-slate-600 tabular-nums">
                  {detail.nirmaanId}
                </span>
                <span aria-hidden="true" className="text-slate-300">
                  ·
                </span>
                <StatusText status={detail.status} />
                {detail.registrationStatus === 'Pending Approval' && (
                  <span className="px-2 py-0.5 text-[11px] font-medium bg-amber-100 text-amber-900 rounded-full">
                    Pending Approval
                  </span>
                )}
                {detail.registrationStatus === 'Rejected' && (
                  <span className="px-2 py-0.5 text-[11px] font-medium bg-red-100 text-red-800 rounded-full">
                    Rejected
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600 mt-1.5">
                <span className="inline-flex items-center gap-1">
                  <User className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                  <span>
                    {detail.age} yrs, {detail.gender}
                  </span>
                </span>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                  <span>
                    {detail.district}, {detail.state}
                  </span>
                </span>
                <span aria-hidden="true">·</span>
                <span>{detail.educationLevel}</span>
                {detail.guardianName && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>Guardian: {detail.guardianName}</span>
                  </>
                )}
                {detail.phone && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">{detail.phone}</span>
                  </>
                )}
                {detail.email && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{detail.email}</span>
                  </>
                )}
                {detail.donorName && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#EEF4FA] border border-[#C6D6EC] text-[#184078] font-medium">
                    <HeartHandshake className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>Donor: {detail.donorName}</span>
                  </span>
                )}
              </div>
              {!readOnly && (
                <div className="mt-3 space-y-2.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setEditingProfile((v) => !v)}
                      className="px-2.5 py-1 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md cursor-pointer"
                    >
                      {editingProfile ? 'Close Edit' : 'Edit Profile'}
                    </button>
                    {detail.registrationStatus === 'Approved' && (
                      <button
                        type="button"
                        onClick={() => setShowRejectBox((v) => !v)}
                        className="px-2.5 py-1 text-xs font-medium text-red-700 bg-red-50 border border-red-200 hover:bg-red-100 rounded-md cursor-pointer"
                      >
                        {showRejectBox ? 'Cancel Reject' : 'Reject Registration'}
                      </button>
                    )}
                    {detail.registrationStatus === 'Rejected' && (
                      <button
                        type="button"
                        disabled={approvingReg}
                        onClick={handleApproveRegistration}
                        className="px-2.5 py-1 text-xs font-semibold text-white bg-[#48A048] hover:bg-[#3B873B] disabled:opacity-50 rounded-md cursor-pointer"
                      >
                        {approvingReg ? 'Approving...' : 'Re-Approve Registration'}
                      </button>
                    )}
                  </div>
                  {detail.registrationStatus === 'Pending Approval' && (
                    <div className="p-3 rounded-lg bg-amber-50/90 border border-amber-200 flex flex-col sm:flex-row sm:items-end gap-2.5">
                      <div className="flex-1 min-w-[200px]">
                        <label
                          htmlFor="approval-donor-name"
                          className="block text-[11px] font-semibold text-amber-900 mb-1"
                        >
                          Donor Name (visible to Admin &amp; Registry only)
                        </label>
                        <input
                          id="approval-donor-name"
                          type="text"
                          maxLength={120}
                          value={approvalDonorName}
                          onChange={(e) => setApprovalDonorName(e.target.value)}
                          placeholder="Enter donor / sponsor name"
                          className="w-full px-2.5 py-1.5 text-xs border border-amber-300 rounded-md bg-white text-slate-900 focus:outline-none focus:border-[#184078]"
                        />
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          disabled={approvingReg || rejectingReg}
                          onClick={handleApproveRegistration}
                          className="px-3.5 py-1.5 text-xs font-semibold text-white bg-[#48A048] hover:bg-[#3B873B] disabled:opacity-50 rounded-md cursor-pointer"
                        >
                          {approvingReg ? 'Approving...' : 'Approve Registration'}
                        </button>
                        <button
                          type="button"
                          disabled={approvingReg || rejectingReg}
                          onClick={() => setShowRejectBox((v) => !v)}
                          className="px-3.5 py-1.5 text-xs font-semibold text-red-700 bg-red-50 hover:bg-red-100 border border-red-300 disabled:opacity-50 rounded-md cursor-pointer"
                        >
                          Reject
                        </button>
                      </div>
                    </div>
                  )}
                  {showRejectBox && detail.registrationStatus !== 'Rejected' && (
                    <div className="p-3 rounded-lg bg-red-50/90 border border-red-200 flex flex-col sm:flex-row sm:items-end gap-2.5">
                      <div className="flex-1 min-w-[200px]">
                        <label
                          htmlFor="reject-registration-reason"
                          className="block text-[11px] font-semibold text-red-900 mb-1"
                        >
                          Rejection Reason (optional — recorded in audit log &amp; timeline)
                        </label>
                        <input
                          id="reject-registration-reason"
                          type="text"
                          maxLength={240}
                          value={rejectReason}
                          onChange={(e) => setRejectReason(e.target.value)}
                          placeholder="e.g. Invalid Govt. ID proof or outside program eligibility"
                          className="w-full px-2.5 py-1.5 text-xs border border-red-300 rounded-md bg-white text-slate-900 focus:outline-none focus:border-red-600"
                        />
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          disabled={rejectingReg}
                          onClick={() => {
                            setShowRejectBox(false);
                            setRejectReason('');
                          }}
                          className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 rounded-md cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          disabled={rejectingReg}
                          onClick={handleRejectRegistration}
                          className="px-3.5 py-1.5 text-xs font-semibold text-white bg-[#C81E25] hover:bg-[#A6171D] disabled:opacity-50 rounded-md cursor-pointer"
                        >
                          {rejectingReg ? 'Rejecting...' : 'Confirm Reject'}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dossier"
            className="p-2 text-slate-500 hover:text-slate-900 rounded-lg hover:bg-slate-200/70 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6 sm:space-y-8">
          {error && (
            <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-4 py-2.5">
              {error}
            </div>
          )}

          {loading ? (
            <div className="space-y-4">
              <div className="h-24 bg-slate-100 rounded-lg animate-pulse" />
              <div className="h-40 bg-slate-100 rounded-lg animate-pulse" />
            </div>
          ) : detail ? (
            <>
              {!readOnly && editingProfile && (
                <form
                  onSubmit={handleSaveProfile}
                  className="p-4 rounded-lg border border-slate-200 bg-slate-50 grid grid-cols-1 sm:grid-cols-3 gap-3"
                >
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Full Name
                    </label>
                    <input
                      type="text"
                      required
                      value={profileFullName}
                      onChange={(e) => setProfileFullName(e.target.value)}
                      className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      State
                    </label>
                    <select
                      required
                      value={profileState}
                      onChange={(e) => {
                        setProfileState(e.target.value);
                        setProfileDistrict('');
                      }}
                      className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
                    >
                      <option value="">Select State / UT...</option>
                      {profileState && !INDIA_STATES.includes(profileState) && (
                        <option value={profileState}>{profileState}</option>
                      )}
                      {INDIA_STATES.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      District
                    </label>
                    <select
                      required
                      disabled={!profileState}
                      value={profileDistrict}
                      onChange={(e) => setProfileDistrict(e.target.value)}
                      className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-md bg-white disabled:bg-slate-100 disabled:text-slate-500"
                    >
                      <option value="">
                        {profileState ? 'Select District...' : 'Select a state first...'}
                      </option>
                      {profileDistrict &&
                        !getDistrictsForState(profileState).includes(profileDistrict) && (
                          <option value={profileDistrict}>{profileDistrict}</option>
                        )}
                      {getDistrictsForState(profileState).map((dist) => (
                        <option key={dist} value={dist}>
                          {dist}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Education Level
                    </label>
                    <input
                      type="text"
                      required
                      value={profileEducation}
                      onChange={(e) => setProfileEducation(e.target.value)}
                      className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Phone
                    </label>
                    <input
                      type="text"
                      value={profilePhone}
                      onChange={(e) => setProfilePhone(e.target.value)}
                      className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-md bg-white font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Portal Email
                    </label>
                    <input
                      type="email"
                      value={profileEmail}
                      onChange={(e) => setProfileEmail(e.target.value)}
                      placeholder="student@gmail.com"
                      className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Donor Name (Admin &amp; Registry only)
                    </label>
                    <input
                      type="text"
                      maxLength={120}
                      value={profileDonorName}
                      onChange={(e) => setProfileDonorName(e.target.value)}
                      placeholder="Optional donor / sponsor"
                      className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Lifecycle Status
                    </label>
                    <select
                      value={profileStatus}
                      onChange={(e) => setProfileStatus(e.target.value)}
                      className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
                    >
                      <option value="Active">Active</option>
                      <option value="Transition Ready">Transition Ready</option>
                      <option value="Placed">Placed</option>
                      <option value="Needs Follow-up">Needs Follow-up</option>
                    </select>
                  </div>
                  <div className="sm:col-span-3 flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setEditingProfile(false)}
                      className="px-3 py-1.5 text-xs text-slate-600 hover:bg-slate-100 rounded-md cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={savingProfile}
                      className="px-3.5 py-1.5 text-xs font-medium text-white bg-[#184078] hover:bg-[#12315C] rounded-md cursor-pointer"
                    >
                      {savingProfile ? 'Saving...' : 'Save Profile'}
                    </button>
                  </div>
                </form>
              )}

              {detail.govtIdType && (
                <div className="rounded-xl border border-slate-200 bg-slate-50/80 px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <div className="flex items-start sm:items-center gap-3 min-w-0">
                    <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#EEF4FA] text-[#184078]">
                      <ShieldCheck className="w-4 h-4" />
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-semibold text-[#0D2448]">
                          Govt. ID ({detail.govtIdType}):
                        </span>
                        <span className="font-mono font-semibold text-[#184078] bg-white px-2 py-0.5 rounded border border-slate-200">
                          {detail.govtIdNumber}
                        </span>
                      </div>
                      {detail.govtIdProofName && (
                        <p className="text-[11px] text-slate-500 mt-1 flex items-center gap-1 truncate">
                          <FileText className="w-3 h-3 shrink-0" />
                          <span className="truncate">{detail.govtIdProofName}</span>
                        </p>
                      )}
                    </div>
                  </div>

                  {detail.govtIdProofData && (
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          const res = await fetch(detail.govtIdProofData!);
                          const blob = await res.blob();
                          const blobUrl = URL.createObjectURL(blob);
                          const win = window.open(blobUrl, '_blank', 'noopener,noreferrer');
                          if (!win) {
                            const a = document.createElement('a');
                            a.href = blobUrl;
                            a.download = detail.govtIdProofName || 'govt-id-proof';
                            document.body.appendChild(a);
                            a.click();
                            a.remove();
                          }
                          setTimeout(() => URL.revokeObjectURL(blobUrl), 60000);
                        } catch {
                          setError('Unable to open attached proof document.');
                        }
                      }}
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#184078] bg-white border border-slate-300 hover:bg-slate-100 rounded-lg cursor-pointer shrink-0"
                    >
                      <span>View Proof</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              )}

              {/* Visual 4-Stage Lifecycle Journey */}
              <section>
                <div className="flex items-center justify-between mb-3">
                  <h3 className="font-display text-sm font-semibold text-slate-900">
                    Unified Lifecycle Progression
                  </h3>
                  <span className="text-xs text-slate-500 tabular-nums">
                    {detail.enrollments.length} program{' '}
                    {detail.enrollments.length === 1 ? 'stage' : 'stages'} recorded
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                  {programs.map((prog, idx) => {
                    const match = detail.enrollments.find(
                      (e) => e.programId === prog.id
                    );
                    const isCompleted =
                      match?.enrollmentStatus === 'Completed' ||
                      match?.enrollmentStatus === 'Placed' ||
                      match?.enrollmentStatus === 'Exited - Ready for Next';
                    const isActive = match?.enrollmentStatus === 'Active';
                    const isRecommended = detail.transitions.some(
                      (t) =>
                        t.toProgramId === prog.id &&
                        (t.status === 'Pending Review' || t.status === 'Referred')
                    );

                    return (
                      <div
                        key={prog.id}
                        className={`p-3.5 rounded-lg border ${
                          isActive
                            ? 'border-[#10B0E0] bg-[#E6F7FD]/50'
                            : isCompleted
                            ? 'border-slate-300 bg-slate-50'
                            : isRecommended
                            ? 'border-[#F8B810] bg-[#FEF8E6]/60'
                            : 'border-slate-200 bg-white'
                        }`}
                      >
                        <div className="flex items-center justify-between text-xs text-slate-500 mb-1">
                          <span className="font-mono tabular-nums">
                            0{idx + 1}
                          </span>
                          {isCompleted && (
                            <Check
                              className="w-3.5 h-3.5 text-[#48A048]"
                              aria-hidden="true"
                            />
                          )}
                        </div>
                        <p className="font-display text-sm font-semibold text-slate-900 truncate">
                          {prog.name}
                        </p>
                        <p className="text-xs text-slate-600 mt-1">
                          {match
                            ? match.enrollmentStatus
                            : isRecommended
                            ? 'Eligible Next Stage'
                            : 'Not Enrolled'}
                        </p>
                      </div>
                    );
                  })}
                </div>
              </section>

              {/* Pending Cross-Program Transition Recommendations */}
              {detail.transitions.filter(
                (t) => t.status === 'Pending Review' || t.status === 'Referred'
              ).length > 0 && (
                <section className="p-4 rounded-lg border border-amber-300 bg-amber-50/50 space-y-3">
                  <h3 className="font-display text-sm font-semibold text-slate-900">
                    Next-Stage Transition Recommendations
                  </h3>
                  {detail.transitions
                    .filter(
                      (t) =>
                        t.status === 'Pending Review' || t.status === 'Referred'
                    )
                    .map((tr) => (
                      <div
                        key={tr.id}
                        className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-amber-200/70 first:border-t-0 first:pt-0"
                      >
                        <div>
                          <div className="flex items-center gap-2 text-sm font-medium text-slate-900">
                            <span>{tr.fromProgramName}</span>
                            <ArrowRight
                              className="w-3.5 h-3.5 text-slate-500"
                              aria-hidden="true"
                            />
                            <span className="text-[#184078]">
                              {tr.toProgramName}
                            </span>
                            <span aria-hidden="true" className="text-slate-300">
                              ·
                            </span>
                            <StatusText status={tr.status} />
                          </div>
                          <p className="text-xs text-slate-600 mt-1">
                            {tr.eligibilityReason}
                          </p>
                        </div>
                        {!readOnly && (
                          <button
                            type="button"
                            onClick={() => handleTransitionEnroll(tr.id)}
                            className="px-3.5 py-2 text-xs font-medium text-white bg-[#184078] hover:bg-[#12315C] rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
                          >
                            Approve &amp; Enroll
                          </button>
                        )}
                      </div>
                    ))}
                </section>
              )}

              {/* Enrollments History & Outcome Updater */}
              <section>
                <div className="flex items-center justify-between mb-3">
                  <h3 className="font-display text-sm font-semibold text-slate-900">
                    Program Enrollments &amp; Outcomes
                  </h3>
                  {!readOnly && (
                    <button
                      type="button"
                      onClick={() => setShowEnrollForm((v) => !v)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-300 hover:bg-slate-50 rounded-lg cursor-pointer whitespace-nowrap"
                    >
                      <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Add Program Enrollment</span>
                    </button>
                  )}
                </div>

                {!readOnly && showEnrollForm && (
                  <form
                    onSubmit={handleAddEnrollment}
                    className="mb-4 p-4 rounded-lg border border-slate-200 bg-slate-50 grid grid-cols-1 sm:grid-cols-4 gap-3"
                  >
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Program
                      </label>
                      <select
                        value={newProgramId}
                        onChange={(e) => setNewProgramId(Number(e.target.value))}
                        className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
                      >
                        {programs.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Cohort
                      </label>
                      <input
                        type="text"
                        required
                        value={newCohort}
                        onChange={(e) => setNewCohort(e.target.value)}
                        className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Center
                      </label>
                      <input
                        type="text"
                        required
                        value={newCenter}
                        onChange={(e) => setNewCenter(e.target.value)}
                        className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
                      />
                    </div>
                    <div className="flex items-end gap-2">
                      <select
                        value={newStatus}
                        onChange={(e) => setNewStatus(e.target.value)}
                        className="flex-1 px-2.5 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
                      >
                        <option value="Active">Active</option>
                        <option value="Completed">Completed</option>
                        <option value="Exited - Ready for Next">
                          Exited - Ready
                        </option>
                        <option value="Placed">Placed</option>
                      </select>
                      <button
                        type="submit"
                        disabled={savingEnroll}
                        className="px-3 py-1.5 text-xs font-medium text-white bg-[#184078] hover:bg-[#12315C] rounded-md cursor-pointer whitespace-nowrap"
                      >
                        {savingEnroll ? 'Saving...' : 'Save'}
                      </button>
                    </div>
                  </form>
                )}

                <div className="border border-slate-200 rounded-lg divide-y divide-slate-200">
                  {detail.enrollments.map((enr) => (
                    <div key={enr.id} className="p-4">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-display text-sm font-semibold text-slate-900">
                              {enr.programName}
                            </span>
                            <span aria-hidden="true" className="text-slate-300">
                              ·
                            </span>
                            <span className="text-xs text-slate-600">
                              {enr.cohort}
                            </span>
                            <span aria-hidden="true" className="text-slate-300">
                              ·
                            </span>
                            <StatusText status={enr.enrollmentStatus} />
                          </div>
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 mt-1">
                            <span>{enr.centerName}</span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums">
                              {enr.enrolledDate}
                              {enr.exitDate ? ` → ${enr.exitDate}` : ' → Present'}
                            </span>
                            {enr.attendancePct !== null && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="tabular-nums">
                                  Attendance {enr.attendancePct}%
                                </span>
                              </>
                            )}
                            {enr.assessmentScore !== null && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="tabular-nums">
                                  Score {enr.assessmentScore}%
                                </span>
                              </>
                            )}
                          </div>
                          {enr.outcomeSummary && (
                            <p className="text-xs text-slate-700 mt-2">
                              {enr.outcomeSummary}
                            </p>
                          )}
                        </div>

                        {!readOnly && (
                          <button
                            type="button"
                            onClick={() => handleOpenEdit(enr)}
                            className="px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-300 hover:bg-slate-50 rounded-md cursor-pointer whitespace-nowrap self-start sm:self-center"
                          >
                            Update Outcome
                          </button>
                        )}
                      </div>

                      {!readOnly && editingEnrollment?.id === enr.id && (
                        <form
                          onSubmit={handleSaveOutcome}
                          className="mt-4 pt-4 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-4 gap-3"
                        >
                          <div>
                            <label className="block text-xs font-medium text-slate-700 mb-1">
                              Outcome Status
                            </label>
                            <select
                              value={editStatus}
                              onChange={(e) => setEditStatus(e.target.value)}
                              className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
                            >
                              <option value="Active">Active</option>
                              <option value="Exited - Ready for Next">
                                Exited - Ready for Next
                              </option>
                              <option value="Completed">Completed</option>
                              <option value="Placed">Placed</option>
                              <option value="Dropped">Dropped</option>
                            </select>
                          </div>
                          <div>
                            <label className="block text-xs font-medium text-slate-700 mb-1">
                              Exit Date
                            </label>
                            <input
                              type="date"
                              value={editExitDate}
                              onChange={(e) => setEditExitDate(e.target.value)}
                              className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-md font-mono tabular-nums"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-medium text-slate-700 mb-1">
                              Assessment Score (%)
                            </label>
                            <input
                              type="number"
                              min={0}
                              max={100}
                              value={editScore}
                              onChange={(e) => setEditScore(e.target.value)}
                              className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-md font-mono tabular-nums"
                            />
                          </div>
                          <div className="sm:col-span-4 flex flex-col sm:flex-row gap-2">
                            <input
                              type="text"
                              value={editSummary}
                              onChange={(e) => setEditSummary(e.target.value)}
                              placeholder="Outcome summary or placement details..."
                              className="flex-1 px-2.5 py-1.5 text-xs border border-slate-300 rounded-md"
                            />
                            <div className="flex items-center gap-2 shrink-0">
                              <button
                                type="button"
                                onClick={() => setEditingEnrollment(null)}
                                className="px-3 py-1.5 text-xs text-slate-600 hover:bg-slate-100 rounded-md cursor-pointer"
                              >
                                Cancel
                              </button>
                              <button
                                type="submit"
                                disabled={savingOutcome}
                                className="px-3.5 py-1.5 text-xs font-medium text-white bg-[#184078] hover:bg-[#12315C] rounded-md cursor-pointer whitespace-nowrap"
                              >
                                {savingOutcome ? 'Saving...' : 'Save & Evaluate'}
                              </button>
                            </div>
                          </div>
                        </form>
                      )}
                    </div>
                  ))}
                </div>
              </section>

              {/* Lifecycle Audit & Counseling Timeline */}
              <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className={readOnly ? 'lg:col-span-12' : 'lg:col-span-7'}>
                  <h3 className="font-display text-sm font-semibold text-slate-900 mb-3">
                    Lifecycle Activity Log
                  </h3>
                  {detail.events.length === 0 ? (
                    <p className="text-xs text-slate-500">
                      No milestones logged yet.
                    </p>
                  ) : (
                    <div className="border border-slate-200 rounded-lg divide-y divide-slate-200">
                      {detail.events.map((ev) => (
                        <div key={ev.id} className="p-3.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-slate-900">
                              {ev.title}
                            </span>
                            <span className="inline-flex items-center gap-1 text-xs font-mono text-slate-500 tabular-nums shrink-0">
                              <Calendar className="w-3 h-3" aria-hidden="true" />
                              {ev.eventDate}
                            </span>
                          </div>
                          {ev.notes && (
                            <p className="text-xs text-slate-600 mt-1">
                              {ev.notes}
                            </p>
                          )}
                          <p className="text-xs text-slate-400 mt-1.5">
                            {ev.eventType} · Recorded by {ev.recordedBy}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {!readOnly && (
                  <div className="lg:col-span-5">
                    <h3 className="font-display text-sm font-semibold text-slate-900 mb-3">
                      Log Counseling or Milestone
                    </h3>
                    <form
                      onSubmit={handleLogEvent}
                      className="p-4 border border-slate-200 rounded-lg bg-slate-50 space-y-3"
                    >
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          Event Type
                        </label>
                        <select
                          value={eventType}
                          onChange={(e) => setEventType(e.target.value)}
                          className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
                        >
                          <option value="Counseling">Counseling Session</option>
                          <option value="Document Verified">
                            Document Verified
                          </option>
                          <option value="Home Visit">Home Visit</option>
                          <option value="Placement">Placement Follow-up</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          Summary Title *
                        </label>
                        <input
                          type="text"
                          required
                          value={eventTitle}
                          onChange={(e) => setEventTitle(e.target.value)}
                          placeholder="e.g. Career guidance call with parent"
                          className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          Notes
                        </label>
                        <textarea
                          rows={3}
                          value={eventNotes}
                          onChange={(e) => setEventNotes(e.target.value)}
                          placeholder="Details for the next program coordinator..."
                          className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
                        />
                      </div>
                      <button
                        type="submit"
                        disabled={savingEvent}
                        className="w-full px-3 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-md cursor-pointer"
                      >
                        {savingEvent ? 'Recording...' : 'Record Milestone'}
                      </button>
                    </form>
                  </div>
                )}
              </section>
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}
