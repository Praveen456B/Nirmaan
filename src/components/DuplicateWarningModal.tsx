import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  Minus,
  ShieldAlert,
  UserCheck,
  X,
} from 'lucide-react';
import type {
  DuplicateCandidateMatch,
  DuplicateCheckResponse,
} from '../lib/duplicateDetection.ts';
import { StatusText } from './StatusText.tsx';

interface DuplicateWarningModalProps {
  duplicateCheck: DuplicateCheckResponse;
  submittingOverride: boolean;
  onViewExistingRecord: (match: DuplicateCandidateMatch) => void;
  onConfirmNewBeneficiary: (reason: string) => void;
  onCancel: () => void;
}

function getSeverityMeta(match: DuplicateCandidateMatch) {
  if (match.severity === 'exact') {
    return {
      label: 'Exact Match Warning',
      badgeClass: 'bg-rose-100 text-[#B91C1C] border-rose-300',
      scoreBg: 'bg-[#E02028] text-white',
    };
  }
  if (match.severity === 'high') {
    return {
      label: 'High-Similarity Duplicate Warning',
      badgeClass: 'bg-orange-100 text-[#C2410C] border-orange-300',
      scoreBg: 'bg-[#EA580C] text-white',
    };
  }
  return {
    label: 'Potential Duplicate Warning',
    badgeClass: 'bg-amber-100 text-[#92400E] border-amber-300',
    scoreBg: 'bg-[#F8B810] text-[#0D2448]',
  };
}

export function DuplicateWarningModal({
  duplicateCheck,
  submittingOverride,
  onViewExistingRecord,
  onConfirmNewBeneficiary,
  onCancel,
}: DuplicateWarningModalProps) {
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [overrideReason, setOverrideReason] = useState('');
  const bodyScrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    bodyScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
  }, [duplicateCheck, selectedIndex]);

  const matches = duplicateCheck.matches;
  const activeMatch = matches[selectedIndex] || matches[0];
  if (!activeMatch) return null;

  const meta = getSeverityMeta(activeMatch);
  const comparisonMap = new Map(
    activeMatch.fieldComparisons.map((c) => [c.field, c])
  );

  const coreRows = [
    {
      label: 'Full Name',
      incoming: duplicateCheck.incomingPreview.fullName || '—',
      existing: activeMatch.fullName,
      matched: comparisonMap.get('fullName')?.matched ?? false,
    },
    {
      label: 'Mobile Number',
      incoming: duplicateCheck.incomingPreview.phone || '—',
      existing: activeMatch.maskedPhone,
      matched: comparisonMap.get('phone')?.matched ?? false,
    },
    {
      label: 'Date of Birth',
      incoming: duplicateCheck.incomingPreview.dateOfBirth || '—',
      existing: activeMatch.dateOfBirth,
      matched: comparisonMap.get('dateOfBirth')?.matched ?? false,
    },
    {
      label: 'Gender',
      incoming: duplicateCheck.incomingPreview.gender || '—',
      existing: activeMatch.gender,
      matched: comparisonMap.get('gender')?.matched ?? false,
    },
    {
      label: 'District',
      incoming: duplicateCheck.incomingPreview.district || '—',
      existing: `${activeMatch.district}, ${activeMatch.state}`,
      matched: comparisonMap.get('district')?.matched ?? false,
    },
  ];

  const aadharComparison = comparisonMap.get('aadhar');

  return (
    <div
      className="fixed inset-0 z-[60] bg-slate-950/65 backdrop-blur-[1px] flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="duplicate-warning-heading"
      aria-describedby="duplicate-warning-desc"
    >
      <div className="bg-white border border-slate-200 rounded-t-2xl sm:rounded-xl w-full max-w-3xl max-h-[94dvh] sm:max-h-[90vh] flex flex-col overflow-hidden shadow-2xl">
        {/* Alert Header */}
        <div className="px-4 sm:px-6 py-4 bg-gradient-to-r from-[#FFF8E6] via-[#FEF3C7]/70 to-white border-b border-amber-200 flex items-start justify-between gap-3 shrink-0">
          <div className="flex items-start gap-3">
            <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F8B810] text-[#0D2448] shadow-xs mt-0.5">
              <AlertTriangle className="w-5 h-5" aria-hidden="true" />
            </span>
            <div>
              <h2
                id="duplicate-warning-heading"
                className="font-display text-base sm:text-lg font-bold text-[#0D2448]"
              >
                Potential Duplicate Beneficiary Detected!
              </h2>
              <p
                id="duplicate-warning-desc"
                className="text-xs sm:text-[13px] text-slate-600 mt-0.5 leading-relaxed"
              >
                We found an existing beneficiary record with similar information. Please review the details below before proceeding with this registration.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onCancel}
            disabled={submittingOverride}
            aria-label="Close duplicate warning"
            className="p-2 text-slate-500 hover:text-slate-900 rounded-lg hover:bg-amber-100/70 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div ref={bodyScrollRef} className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
          {/* Multiple Candidate Selector (up to top 3) */}
          {matches.length > 1 && (
            <div className="space-y-1.5">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Top {matches.length} Similar Existing Records Found
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {matches.map((m, idx) => {
                  const isActive = idx === selectedIndex;
                  const itemMeta = getSeverityMeta(m);
                  return (
                    <button
                      key={m.beneficiaryId}
                      type="button"
                      onClick={() => setSelectedIndex(idx)}
                      className={`text-left p-2.5 rounded-lg border transition-all cursor-pointer ${
                        isActive
                          ? 'border-[#184078] bg-[#EEF4FA] ring-2 ring-[#10B0E0]/30'
                          : 'border-slate-200 bg-white hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[11px] font-bold text-[#184078]">
                          {m.nirmaanId}
                        </span>
                        <span
                          className={`px-1.5 py-0.5 rounded text-[11px] font-mono font-bold ${itemMeta.scoreBg}`}
                        >
                          {m.similarityScore}%
                        </span>
                      </div>
                      <p className="text-xs font-semibold text-slate-900 truncate mt-1">
                        {m.fullName}
                      </p>
                      <p className="text-[11px] text-slate-500 truncate">
                        {m.currentStage}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Active Existing Beneficiary Summary Card */}
          <div className="rounded-xl border border-[#D0DCEB] bg-[#F8FBFE] p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-xs font-bold text-[#184078] bg-white px-2 py-0.5 rounded border border-[#C6D6EC]">
                  {activeMatch.nirmaanId}
                </span>
                <span
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold border ${meta.badgeClass}`}
                >
                  <ShieldAlert className="w-3 h-3" />
                  {meta.label}
                </span>
                <StatusText status={activeMatch.status} />
              </div>
              <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-600 pt-1">
                <span className="font-medium text-slate-700">Interventions:</span>
                {activeMatch.enrolledPrograms.map((prog) => (
                  <span
                    key={prog}
                    className="px-2 py-0.5 rounded bg-white border border-slate-200 text-[11px] font-medium text-[#0D2448]"
                  >
                    {prog}
                  </span>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-3 shrink-0 sm:text-right">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  Similarity Score
                </p>
                <p className="font-display text-2xl font-bold text-[#184078] tabular-nums">
                  {activeMatch.similarityScore}%
                </p>
              </div>
            </div>
          </div>

          {/* Side-by-Side Comparison Table */}
          <div className="border border-slate-200 rounded-xl overflow-hidden">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-100/90 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-600">
                  <th className="py-2.5 px-3 sm:px-4">Attribute</th>
                  <th className="py-2.5 px-3 sm:px-4">New Registration</th>
                  <th className="py-2.5 px-3 sm:px-4">Existing Record</th>
                  <th className="py-2.5 px-3 sm:px-4 text-right">Match</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {coreRows.map((row) => (
                  <tr
                    key={row.label}
                    className={
                      row.matched
                        ? 'bg-emerald-50/60'
                        : 'bg-white text-slate-600'
                    }
                  >
                    <td className="py-2.5 px-3 sm:px-4 font-semibold text-slate-800">
                      {row.label}
                    </td>
                    <td className="py-2.5 px-3 sm:px-4 font-medium text-slate-900">
                      {row.incoming}
                    </td>
                    <td className="py-2.5 px-3 sm:px-4 font-medium text-slate-900">
                      {row.existing}
                    </td>
                    <td className="py-2.5 px-3 sm:px-4 text-right whitespace-nowrap">
                      {row.matched ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-100 text-[#2D6E2D]">
                          <CheckCircle2 className="w-3 h-3" />
                          Match
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-slate-100 text-slate-500">
                          <Minus className="w-3 h-3" />
                          Different
                        </span>
                      )}
                    </td>
                  </tr>
                ))}

                {aadharComparison && (
                  <tr
                    className={
                      aadharComparison.matched
                        ? 'bg-emerald-50/70'
                        : 'bg-white text-slate-600'
                    }
                  >
                    <td className="py-2.5 px-3 sm:px-4 font-semibold text-slate-800">
                      Aadhaar ID
                    </td>
                    <td className="py-2.5 px-3 sm:px-4 text-slate-700">
                      {aadharComparison.incomingDisplay}
                    </td>
                    <td className="py-2.5 px-3 sm:px-4 text-slate-700">
                      {aadharComparison.existingDisplay}
                    </td>
                    <td className="py-2.5 px-3 sm:px-4 text-right whitespace-nowrap">
                      {aadharComparison.matched ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-100 text-[#2D6E2D]">
                          <CheckCircle2 className="w-3 h-3" />
                          Exact Match
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-slate-100 text-slate-500">
                          <Minus className="w-3 h-3" />
                          Different
                        </span>
                      )}
                    </td>
                  </tr>
                )}

                <tr className="bg-[#EEF4FA]/70 border-t border-[#C6D6EC]">
                  <td className="py-2.5 px-3 sm:px-4 font-bold text-[#0D2448]">
                    Similarity Score
                  </td>
                  <td className="py-2.5 px-3 sm:px-4 text-slate-400 font-mono">
                    —
                  </td>
                  <td className="py-2.5 px-3 sm:px-4 font-mono font-bold text-[#184078]">
                    {activeMatch.similarityScore}%
                  </td>
                  <td className="py-2.5 px-3 sm:px-4 text-right text-[11px] font-semibold text-[#184078]">
                    Threshold ≥ {duplicateCheck.thresholdPct}%
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <div className="rounded-lg bg-sky-50 border border-sky-200 px-3.5 py-2.5 text-xs text-sky-900">
            <strong>Cross-Program Reminder:</strong> If this is the same learner joining another Nirmaan program, click <strong>View Existing Record</strong> to enroll them under their existing Nirmaan ID instead of creating a duplicate identity.
          </div>

          {/* Optional Override Reason when confirming new beneficiary */}
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Verification Note / Override Reason (recorded in audit log if registering as new)
            </label>
            <input
              type="text"
              maxLength={240}
              value={overrideReason}
              onChange={(e) => setOverrideReason(e.target.value)}
              placeholder="e.g. Twin sibling sharing guardian mobile number; verified separate Aadhaar/email"
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-[#184078]"
            />
          </div>
        </div>

        {/* Footer Actions */}
        <div className="px-4 sm:px-6 py-3.5 bg-slate-50 border-t border-slate-200 flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-2.5 shrink-0">
          <button
            type="button"
            disabled={submittingOverride}
            onClick={onCancel}
            className="px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
          >
            Cancel Registration
          </button>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
            <button
              type="button"
              disabled={submittingOverride}
              onClick={() => onViewExistingRecord(activeMatch)}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#184078] bg-[#EEF4FA] border border-[#184078]/30 hover:bg-[#DCE9F7] rounded-lg transition-colors cursor-pointer"
            >
              <Eye className="w-3.5 h-3.5" />
              View Existing Record
            </button>

            <button
              type="button"
              disabled={submittingOverride}
              onClick={() => onConfirmNewBeneficiary(overrideReason.trim())}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#184078] hover:bg-[#12315C] disabled:opacity-50 rounded-lg transition-colors cursor-pointer"
            >
              <UserCheck className="w-3.5 h-3.5" />
              {submittingOverride
                ? 'Creating New Record...'
                : 'This Is a New Beneficiary – Continue Registration'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
