import { useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { FileText, ShieldCheck, Trash2, Upload, X } from 'lucide-react';
import { ApiError, apiFetch } from '../lib/api.ts';
import type {
  DuplicateCandidateMatch,
  DuplicateCheckResponse,
} from '../lib/duplicateDetection.ts';
import { DuplicateWarningModal } from './DuplicateWarningModal.tsx';
import {
  ALLOWED_EDUCATION_LEVELS,
  ALLOWED_GENDERS,
  ALLOWED_GOVT_ID_TYPES,
  ALLOWED_INCOME_BANDS,
  ALLOWED_PROOF_MIME_TYPES,
  MAX_PROOF_BYTES,
  validateBeneficiaryRegistrationInput,
  type BeneficiaryFieldErrors,
  type BeneficiaryRegistrationFields,
} from '../lib/validation.ts';
import { getDistrictsForState, INDIA_STATES } from '../lib/indiaLocations.ts';
import type { Program } from '../types.ts';

interface RegisterBeneficiaryModalProps {
  programs: Program[];
  onClose: () => void;
  onCreated: () => void;
  onSelectExistingBeneficiary?: (beneficiaryId: number) => void;
  requiresApproval?: boolean;
}

export function RegisterBeneficiaryModal({
  programs,
  onClose,
  onCreated,
  onSelectExistingBeneficiary,
  requiresApproval = false,
}: RegisterBeneficiaryModalProps) {
  const today = new Date().toISOString().slice(0, 10);

  const [fullName, setFullName] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState('2009-06-15');
  const [gender, setGender] = useState<string>('Female');
  const [guardianName, setGuardianName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [state, setState] = useState('');
  const [district, setDistrict] = useState('');
  const availableDistricts = state ? getDistrictsForState(state) : [];
  const [educationLevel, setEducationLevel] = useState<string>('Grade 10 Completed');
  const [householdIncomeBand, setHouseholdIncomeBand] = useState<string>('Below ₹1.5L / yr');
  const [initialProgramCode, setInitialProgramCode] = useState(
    programs[0]?.code || 'SCH-ADOPT'
  );
  const [cohort, setCohort] = useState('2026-27 Cohort');
  const [centerName, setCenterName] = useState('ZPHS Madhapur, Hyderabad');
  const [enrolledDate, setEnrolledDate] = useState(today);
  const [govtIdType, setGovtIdType] = useState('');
  const [govtIdNumber, setGovtIdNumber] = useState('');
  const [govtIdProofName, setGovtIdProofName] = useState('');
  const [govtIdProofMime, setGovtIdProofMime] = useState('');
  const [govtIdProofData, setGovtIdProofData] = useState('');
  const [govtIdProofSizeLabel, setGovtIdProofSizeLabel] = useState('');
  const proofInputRef = useRef<HTMLInputElement | null>(null);
  const formScrollRef = useRef<HTMLFormElement | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const scrollModalToTop = () => {
    formScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const [checkingDuplicates, setCheckingDuplicates] = useState(false);
  const [submittingOverride, setSubmittingOverride] = useState(false);
  const [duplicateWarning, setDuplicateWarning] =
    useState<DuplicateCheckResponse | null>(null);
  const [pendingPayload, setPendingPayload] =
    useState<BeneficiaryRegistrationFields | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<BeneficiaryFieldErrors>({});

  const clearGovtIdProof = () => {
    setGovtIdProofName('');
    setGovtIdProofMime('');
    setGovtIdProofData('');
    setGovtIdProofSizeLabel('');
    if (proofInputRef.current) proofInputRef.current.value = '';
    clearFieldError('govtIdProofData');
  };

  const handleProofFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (
      !ALLOWED_PROOF_MIME_TYPES.includes(
        file.type as (typeof ALLOWED_PROOF_MIME_TYPES)[number]
      )
    ) {
      clearGovtIdProof();
      setFieldErrors((prev) => ({
        ...prev,
        govtIdProofData: 'Proof must be a PDF, JPG, PNG, or WEBP file.',
      }));
      return;
    }

    if (file.size <= 0 || file.size > MAX_PROOF_BYTES) {
      clearGovtIdProof();
      setFieldErrors((prev) => ({
        ...prev,
        govtIdProofData: 'Proof file size must be 2 MB or smaller.',
      }));
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      if (!result) {
        setFieldErrors((prev) => ({
          ...prev,
          govtIdProofData: 'Unable to read selected proof file.',
        }));
        return;
      }
      setGovtIdProofName(file.name);
      setGovtIdProofMime(file.type);
      setGovtIdProofData(result);
      setGovtIdProofSizeLabel(
        file.size >= 1024 * 1024
          ? `${(file.size / (1024 * 1024)).toFixed(2)} MB`
          : `${Math.max(1, Math.round(file.size / 1024))} KB`
      );
      clearFieldError('govtIdProofData');
    };
    reader.onerror = () => {
      setFieldErrors((prev) => ({
        ...prev,
        govtIdProofData: 'Unable to read selected proof file.',
      }));
    };
    reader.readAsDataURL(file);
  };

  const clearFieldError = (field: keyof BeneficiaryRegistrationFields) => {
    setFieldErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  };

  const inputClass = (field: keyof BeneficiaryRegistrationFields, extra = '') =>
    `w-full px-3 py-2 text-sm border rounded-lg focus:outline-none ${
      fieldErrors[field]
        ? 'border-red-500 bg-red-50/40 focus:border-red-600'
        : 'border-slate-300 focus:border-[#184078]'
    } ${extra}`.trim();

  const submitRegistration = async (
    payload: BeneficiaryRegistrationFields,
    duplicateOverride?: {
      confirmedNew: boolean;
      reason?: string;
      acknowledgedCandidateIds: number[];
    }
  ) => {
    try {
      await apiFetch('/api/beneficiaries', {
        method: 'POST',
        body: JSON.stringify(
          duplicateOverride ? { ...payload, duplicateOverride } : payload
        ),
      });
      setDuplicateWarning(null);
      setPendingPayload(null);
      onCreated();
      onClose();
    } catch (err: unknown) {
      if (
        err instanceof ApiError &&
        err.status === 409 &&
        err.data?.code === 'POTENTIAL_DUPLICATE_DETECTED' &&
        err.data?.duplicateCheck
      ) {
        setPendingPayload(payload);
        setDuplicateWarning(err.data.duplicateCheck as DuplicateCheckResponse);
        scrollModalToTop();
        return;
      }
      setDuplicateWarning(null);
      setError(
        err instanceof Error ? err.message : 'Unable to register beneficiary.'
      );
      scrollModalToTop();
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    const validation = validateBeneficiaryRegistrationInput(
      {
        fullName,
        dateOfBirth,
        gender,
        guardianName,
        phone,
        email,
        district,
        state,
        educationLevel,
        householdIncomeBand,
        govtIdType,
        govtIdNumber,
        govtIdProofName,
        govtIdProofMime,
        govtIdProofData,
        initialProgramCode,
        cohort,
        centerName,
        enrolledDate,
      },
      programs.map((p) => p.code)
    );

    if (!validation.valid) {
      setFieldErrors(validation.errors);
      setError('Please fix the highlighted validation errors before submitting.');
      scrollModalToTop();
      return;
    }

    setFieldErrors({});
    setSubmitting(true);
    setCheckingDuplicates(true);
    try {
      const dupCheck = await apiFetch<DuplicateCheckResponse>(
        '/api/beneficiaries/check-duplicates',
        {
          method: 'POST',
          body: JSON.stringify({
            fullName: validation.sanitized.fullName,
            phone: validation.sanitized.phone,
            dateOfBirth: validation.sanitized.dateOfBirth,
            gender: validation.sanitized.gender,
            district: validation.sanitized.district,
            govtIdType: validation.sanitized.govtIdType,
            govtIdNumber: validation.sanitized.govtIdNumber,
          }),
        }
      );

      if (dupCheck.hasDuplicates && dupCheck.matches.length > 0) {
        setPendingPayload(validation.sanitized);
        setDuplicateWarning(dupCheck);
        scrollModalToTop();
        return;
      }

      setCheckingDuplicates(false);
      await submitRegistration(validation.sanitized);
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : 'Unable to register beneficiary.'
      );
      scrollModalToTop();
    } finally {
      setCheckingDuplicates(false);
      setSubmitting(false);
    }
  };

  const recordDuplicateDecision = async (
    decision: 'Existing Record Used' | 'Cancelled',
    selectedMatch?: DuplicateCandidateMatch
  ) => {
    if (!duplicateWarning) return;
    try {
      await apiFetch('/api/beneficiaries/duplicate-decision', {
        method: 'POST',
        body: JSON.stringify({
          decision,
          incomingName: duplicateWarning.incomingPreview.fullName,
          selectedNirmaanId: selectedMatch?.nirmaanId,
          matches: duplicateWarning.matches.map((m) => ({
            nirmaanId: m.nirmaanId,
            similarityScore: m.similarityScore,
            matchingFields: m.matchingFields,
          })),
        }),
      });
    } catch {
      // Audit logging should not block user navigation or cancellation
    }
  };

  const handleViewExistingRecord = async (match: DuplicateCandidateMatch) => {
    await recordDuplicateDecision('Existing Record Used', match);
    setDuplicateWarning(null);
    setPendingPayload(null);
    if (onSelectExistingBeneficiary) {
      onSelectExistingBeneficiary(match.beneficiaryId);
    } else {
      onClose();
    }
  };

  const handleConfirmNewBeneficiary = async (reason: string) => {
    if (!pendingPayload || !duplicateWarning) return;
    setSubmittingOverride(true);
    try {
      await submitRegistration(pendingPayload, {
        confirmedNew: true,
        reason,
        acknowledgedCandidateIds: duplicateWarning.matches.map(
          (m) => m.beneficiaryId
        ),
      });
    } finally {
      setSubmittingOverride(false);
    }
  };

  const handleCancelDuplicateWarning = async () => {
    await recordDuplicateDecision('Cancelled');
    setDuplicateWarning(null);
    setPendingPayload(null);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/50 flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="register-modal-title"
    >
      <div className="bg-white border border-slate-200 rounded-t-2xl sm:rounded-xl w-full max-w-2xl max-h-[94dvh] sm:max-h-[90vh] flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-4 sm:px-6 py-4 border-b border-slate-200 shrink-0">
          <div>
            <h2
              id="register-modal-title"
              className="font-display text-lg font-semibold text-slate-900"
            >
              Register Unified Beneficiary
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Assigns a single Nirmaan ID that persists across all interventions.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close registration modal"
            className="p-2 text-slate-500 hover:text-slate-900 rounded-lg hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form
          ref={formScrollRef}
          onSubmit={handleSubmit}
          noValidate
          className="p-4 sm:p-6 space-y-5 overflow-y-auto flex-1"
        >
          {requiresApproval && (
            <div className="text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-lg px-4 py-2.5">
              Registry submissions are saved as <strong>Pending Approval</strong> until reviewed and approved by an Administrator.
            </div>
          )}
          {error && (
            <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-4 py-2.5">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Full Name *
              </label>
              <input
                type="text"
                required
                maxLength={100}
                value={fullName}
                onChange={(e) => {
                  setFullName(e.target.value);
                  clearFieldError('fullName');
                }}
                placeholder="e.g. Aarav Kulkarni"
                className={inputClass('fullName')}
              />
              {fieldErrors.fullName && (
                <p className="text-xs text-red-600 mt-1">{fieldErrors.fullName}</p>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Date of Birth *
              </label>
              <input
                type="date"
                required
                max={today}
                value={dateOfBirth}
                onChange={(e) => {
                  setDateOfBirth(e.target.value);
                  clearFieldError('dateOfBirth');
                }}
                className={inputClass('dateOfBirth', 'font-mono tabular-nums')}
              />
              {fieldErrors.dateOfBirth && (
                <p className="text-xs text-red-600 mt-1">{fieldErrors.dateOfBirth}</p>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Gender *
              </label>
              <select
                value={gender}
                onChange={(e) => {
                  setGender(e.target.value);
                  clearFieldError('gender');
                }}
                className={inputClass('gender', 'bg-white')}
              >
                {ALLOWED_GENDERS.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
              {fieldErrors.gender && (
                <p className="text-xs text-red-600 mt-1">{fieldErrors.gender}</p>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Current Education Level *
              </label>
              <select
                value={educationLevel}
                onChange={(e) => {
                  setEducationLevel(e.target.value);
                  clearFieldError('educationLevel');
                }}
                className={inputClass('educationLevel', 'bg-white')}
              >
                {ALLOWED_EDUCATION_LEVELS.map((lvl) => (
                  <option key={lvl} value={lvl}>
                    {lvl}
                  </option>
                ))}
              </select>
              {fieldErrors.educationLevel && (
                <p className="text-xs text-red-600 mt-1">
                  {fieldErrors.educationLevel}
                </p>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Guardian / Parent Name
              </label>
              <input
                type="text"
                maxLength={100}
                value={guardianName}
                onChange={(e) => {
                  setGuardianName(e.target.value);
                  clearFieldError('guardianName');
                }}
                placeholder="Optional"
                className={inputClass('guardianName')}
              />
              {fieldErrors.guardianName && (
                <p className="text-xs text-red-600 mt-1">
                  {fieldErrors.guardianName}
                </p>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Contact Phone *
              </label>
              <input
                type="tel"
                required
                maxLength={20}
                value={phone}
                onChange={(e) => {
                  setPhone(e.target.value);
                  clearFieldError('phone');
                }}
                placeholder="+91 98480 11204"
                className={inputClass('phone', 'font-mono')}
              />
              {fieldErrors.phone && (
                <p className="text-xs text-red-600 mt-1">{fieldErrors.phone}</p>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Login Email (Beneficiary Portal) *
              </label>
              <input
                type="email"
                required
                maxLength={160}
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  clearFieldError('email');
                }}
                placeholder="student@gmail.com"
                className={inputClass('email')}
              />
              <p className="text-[11px] text-slate-500 mt-1">
                Once approved, the beneficiary can sign in as Beneficiary using this Google email.
              </p>
              {fieldErrors.email && (
                <p className="text-xs text-red-600 mt-1">{fieldErrors.email}</p>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                State *
              </label>
              <select
                required
                value={state}
                onChange={(e) => {
                  const nextState = e.target.value;
                  setState(nextState);
                  setDistrict('');
                  clearFieldError('state');
                  clearFieldError('district');
                }}
                className={inputClass('state', 'bg-white')}
              >
                <option value="">Select State / UT...</option>
                {INDIA_STATES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
              {fieldErrors.state && (
                <p className="text-xs text-red-600 mt-1">{fieldErrors.state}</p>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                District *
              </label>
              <select
                required
                disabled={!state}
                value={district}
                onChange={(e) => {
                  setDistrict(e.target.value);
                  clearFieldError('district');
                }}
                className={inputClass(
                  'district',
                  state ? 'bg-white' : 'bg-slate-100 text-slate-500 cursor-not-allowed'
                )}
              >
                <option value="">
                  {state ? 'Select District...' : 'Select a state first...'}
                </option>
                {availableDistricts.map((dist) => (
                  <option key={dist} value={dist}>
                    {dist}
                  </option>
                ))}
              </select>
              {fieldErrors.district && (
                <p className="text-xs text-red-600 mt-1">{fieldErrors.district}</p>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Household Income Band
              </label>
              <select
                value={householdIncomeBand}
                onChange={(e) => {
                  setHouseholdIncomeBand(e.target.value);
                  clearFieldError('householdIncomeBand');
                }}
                className={inputClass('householdIncomeBand', 'bg-white')}
              >
                {ALLOWED_INCOME_BANDS.map((band) => (
                  <option key={band} value={band}>
                    {band}
                  </option>
                ))}
              </select>
              {fieldErrors.householdIncomeBand && (
                <p className="text-xs text-red-600 mt-1">
                  {fieldErrors.householdIncomeBand}
                </p>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Entry Program *
              </label>
              <select
                value={initialProgramCode}
                onChange={(e) => {
                  setInitialProgramCode(e.target.value);
                  clearFieldError('initialProgramCode');
                }}
                className={inputClass('initialProgramCode', 'bg-white')}
              >
                {programs.map((p) => (
                  <option key={p.id} value={p.code}>
                    {p.name} ({p.category})
                  </option>
                ))}
              </select>
              {fieldErrors.initialProgramCode && (
                <p className="text-xs text-red-600 mt-1">
                  {fieldErrors.initialProgramCode}
                </p>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Cohort / Batch *
              </label>
              <input
                type="text"
                required
                maxLength={80}
                value={cohort}
                onChange={(e) => {
                  setCohort(e.target.value);
                  clearFieldError('cohort');
                }}
                className={inputClass('cohort')}
              />
              {fieldErrors.cohort && (
                <p className="text-xs text-red-600 mt-1">{fieldErrors.cohort}</p>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                School / Training Center *
              </label>
              <input
                type="text"
                required
                maxLength={120}
                value={centerName}
                onChange={(e) => {
                  setCenterName(e.target.value);
                  clearFieldError('centerName');
                }}
                className={inputClass('centerName')}
              />
              {fieldErrors.centerName && (
                <p className="text-xs text-red-600 mt-1">{fieldErrors.centerName}</p>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Enrollment Date *
              </label>
              <input
                type="date"
                required
                min="2000-01-01"
                value={enrolledDate}
                onChange={(e) => {
                  setEnrolledDate(e.target.value);
                  clearFieldError('enrolledDate');
                }}
                className={inputClass('enrolledDate', 'font-mono tabular-nums')}
              />
              {fieldErrors.enrolledDate && (
                <p className="text-xs text-red-600 mt-1">
                  {fieldErrors.enrolledDate}
                </p>
              )}
            </div>
          </div>

          {/* Government ID Verification Section */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-[#184078]" />
                <div>
                  <h3 className="text-xs font-semibold text-[#0D2448]">
                    Government ID Verification *
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Required — select ID type, enter ID number, and attach verification proof.
                  </p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Govt. ID Type *
                </label>
                <select
                  required
                  value={govtIdType}
                  onChange={(e) => {
                    const nextType = e.target.value;
                    setGovtIdType(nextType);
                    clearFieldError('govtIdType');
                    if (!nextType) {
                      setGovtIdNumber('');
                      clearFieldError('govtIdNumber');
                    }
                  }}
                  className={inputClass('govtIdType', 'bg-white')}
                >
                  <option value="">Select Govt. ID Type...</option>
                  {ALLOWED_GOVT_ID_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
                {fieldErrors.govtIdType && (
                  <p className="text-xs text-red-600 mt-1">{fieldErrors.govtIdType}</p>
                )}
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Govt. ID Number *
                </label>
                <input
                  type="text"
                  required
                  disabled={!govtIdType}
                  maxLength={30}
                  value={govtIdNumber}
                  onChange={(e) => {
                    setGovtIdNumber(e.target.value);
                    clearFieldError('govtIdNumber');
                  }}
                  placeholder={
                    govtIdType === 'Aadhar'
                      ? '1234 5678 9012'
                      : govtIdType === 'PAN'
                      ? 'ABCDE1234F'
                      : govtIdType === 'Voter'
                      ? 'ABC1234567'
                      : govtIdType === 'Other'
                      ? 'Enter Govt. ID number'
                      : 'Select ID type first'
                  }
                  className={inputClass(
                    'govtIdNumber',
                    `font-mono uppercase ${
                      govtIdType ? 'bg-white' : 'bg-slate-100 text-slate-500 cursor-not-allowed'
                    }`
                  )}
                />
                {fieldErrors.govtIdNumber && (
                  <p className="text-xs text-red-600 mt-1">{fieldErrors.govtIdNumber}</p>
                )}
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Attach Proof (PDF, JPG, PNG, WEBP — max 2 MB) *
                </label>

                <input
                  ref={proofInputRef}
                  type="file"
                  accept=".pdf,.png,.jpg,.jpeg,.webp,application/pdf,image/png,image/jpeg,image/webp"
                  onChange={handleProofFileChange}
                  className="hidden"
                  id="govt-id-proof-input"
                />

                {!govtIdProofData ? (
                  <label
                    htmlFor="govt-id-proof-input"
                    className={`flex items-center justify-between gap-3 w-full px-3.5 py-2.5 rounded-lg border border-dashed cursor-pointer transition-colors ${
                      fieldErrors.govtIdProofData
                        ? 'border-red-500 bg-red-50/50 text-red-700'
                        : 'border-slate-300 bg-white hover:border-[#184078] hover:bg-[#F8FBFE] text-slate-600'
                    }`}
                  >
                    <span className="inline-flex items-center gap-2 text-xs font-medium">
                      <Upload className="w-4 h-4 text-[#184078] shrink-0" />
                      <span>Click to upload ID proof document</span>
                    </span>
                    <span className="text-[11px] font-mono text-slate-400">
                      PDF / Image ≤ 2 MB
                    </span>
                  </label>
                ) : (
                  <div className="flex items-center justify-between gap-3 px-3.5 py-2 rounded-lg border border-[#10B0E0]/40 bg-[#F0F9FF]">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <FileText className="w-4 h-4 text-[#184078] shrink-0" />
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[#0D2448] truncate">
                          {govtIdProofName}
                        </p>
                        <p className="text-[11px] text-slate-500 font-mono">
                          {govtIdProofMime} • {govtIdProofSizeLabel}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <label
                        htmlFor="govt-id-proof-input"
                        className="px-2 py-1 text-[11px] font-medium text-[#184078] hover:bg-white rounded cursor-pointer border border-slate-200"
                      >
                        Replace
                      </label>
                      <button
                        type="button"
                        onClick={clearGovtIdProof}
                        title="Remove attachment"
                        className="p-1 text-red-600 hover:bg-red-50 rounded cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                )}

                {fieldErrors.govtIdProofData && (
                  <p className="text-xs text-red-600 mt-1">{fieldErrors.govtIdProofData}</p>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2.5 sm:gap-3 pt-4 border-t border-slate-200">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 sm:py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer text-center"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2.5 sm:py-2 text-sm font-medium text-white bg-[#184078] hover:bg-[#12315C] disabled:opacity-50 rounded-lg transition-colors cursor-pointer whitespace-nowrap text-center"
            >
              {submitting
                ? 'Registering...'
                : requiresApproval
                ? 'Submit for Approval'
                : 'Create Unified Record'}
            </button>
          </div>
        </form>
      </div>

      {duplicateWarning && (
        <DuplicateWarningModal
          duplicateCheck={duplicateWarning}
          submittingOverride={submittingOverride}
          onViewExistingRecord={handleViewExistingRecord}
          onConfirmNewBeneficiary={handleConfirmNewBeneficiary}
          onCancel={handleCancelDuplicateWarning}
        />
      )}
    </div>
  );
}
