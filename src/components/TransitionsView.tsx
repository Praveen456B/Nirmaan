import { useState } from 'react';
import { ArrowRight, ChevronLeft, ChevronRight, RefreshCw } from 'lucide-react';
import { apiFetch } from '../lib/api.ts';
import type { TransitionRecommendation } from '../types.ts';
import { StatusText } from './StatusText.tsx';

interface TransitionsViewProps {
  transitions: TransitionRecommendation[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  statusFilter: string;
  loading: boolean;
  onStatusFilterChange: (status: string) => void;
  onPageChange: (nextPage: number) => void;
  onRefresh: () => void;
  onSelectBeneficiary: (id: number) => void;
  readOnly?: boolean;
}

export function TransitionsView({
  transitions,
  total,
  page,
  pageSize,
  totalPages,
  statusFilter,
  loading,
  onStatusFilterChange,
  onPageChange,
  onRefresh,
  onSelectBeneficiary,
  readOnly = false,
}: TransitionsViewProps) {
  const [scanning, setScanning] = useState(false);
  const [scanMsg, setScanMsg] = useState<string | null>(null);
  const [enrollingId, setEnrollingId] = useState<number | null>(null);
  const [cohortInput, setCohortInput] = useState('2026 Q4 Transition Cohort');
  const [centerInput, setCenterInput] = useState('');
  const [processingId, setProcessingId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const startIdx = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const endIdx = Math.min(total, page * pageSize);

  const handleRunScan = async () => {
    setScanning(true);
    setError(null);
    setScanMsg(null);
    try {
      const res = await apiFetch<{ scanned: number; generated: number }>(
        '/api/transitions/evaluate',
        { method: 'POST' }
      );
      setScanMsg(
        `Evaluated ${res.scanned.toLocaleString()} unified records; identified ${res.generated.toLocaleString()} new eligible transitions.`
      );
      onRefresh();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Eligibility scan failed.');
    } finally {
      setScanning(false);
    }
  };

  const handleAction = async (
    tr: TransitionRecommendation,
    action: 'refer' | 'enroll' | 'dismiss'
  ) => {
    setProcessingId(tr.id);
    setError(null);
    try {
      await apiFetch(`/api/transitions/${tr.id}/action`, {
        method: 'POST',
        body: JSON.stringify({
          action,
          cohort: action === 'enroll' ? cohortInput : undefined,
          centerName:
            action === 'enroll'
              ? centerInput || `Nirmaan ${tr.district || 'Regional'} Center`
              : undefined,
        }),
      });
      setEnrollingId(null);
      onRefresh();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Action failed.');
    } finally {
      setProcessingId(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="bg-white/95 border border-[#D0DCEB] rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
        <div
          className="flex items-center gap-1 p-1 bg-[#E6EEF8] rounded-lg overflow-x-auto no-scrollbar max-w-full"
          role="tablist"
          aria-label="Filter transition queue"
        >
          {['Pending Review', 'Referred', 'Enrolled', 'All'].map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => onStatusFilterChange(st)}
              className={`px-3 py-1.5 min-h-[34px] text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                statusFilter === st
                  ? 'bg-white text-[#184078] shadow-xs'
                  : 'text-[#2F496B] hover:text-[#184078]'
              }`}
            >
              {st}
            </button>
          ))}
        </div>

        {!readOnly && (
          <button
            type="button"
            onClick={handleRunScan}
            disabled={scanning}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2.5 sm:py-2 min-h-[38px] text-xs font-medium text-white bg-[#184078] hover:bg-[#12315C] disabled:opacity-50 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${scanning ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span>{scanning ? 'Scanning Records...' : 'Evaluate Eligibility'}</span>
          </button>
        )}
      </div>

      {scanMsg && (
        <div className="text-xs text-[#184078] bg-[#E6F7FD] border border-[#B3E4F5] rounded-lg px-4 py-2.5">
          {scanMsg}
        </div>
      )}

      {error && (
        <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-4 py-2.5">
          {error}
        </div>
      )}

      <div className="bg-white/95 border border-[#D0DCEB] rounded-xl overflow-hidden shadow-xs">
        {loading ? (
          <div className="p-6 space-y-3">
            {[1, 2, 3].map((i) => (
              <div
                key={i}
                className="h-16 bg-slate-100 rounded-lg animate-pulse"
              />
            ))}
          </div>
        ) : transitions.length === 0 ? (
          <div className="p-12 text-center">
            <h3 className="font-display text-base font-semibold text-slate-900">
              No transitions in {statusFilter}
            </h3>
            <p className="text-sm text-slate-500 mt-1">
              {readOnly
                ? 'No transition recommendations currently match this status filter.'
                : 'Click Evaluate Eligibility to check completed School Adoption or Skill Development records for next-stage readiness.'}
            </p>
          </div>
        ) : (
          <>
            <div className="divide-y divide-[#E2EAF4]">
              {transitions.map((tr) => (
                <div
                  key={tr.id}
                  className="p-5 hover:bg-[#F2F7FD] transition-colors"
                >
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <button
                          type="button"
                          onClick={() => onSelectBeneficiary(tr.beneficiaryId)}
                          className="font-display text-sm font-semibold text-slate-900 hover:text-[#184078] cursor-pointer"
                        >
                          {tr.fullName}
                        </button>
                        <span className="font-mono text-xs text-slate-500 tabular-nums">
                          {tr.nirmaanId}
                        </span>
                        <span aria-hidden="true" className="text-slate-300">
                          ·
                        </span>
                        <span className="text-xs text-slate-600">
                          {tr.district}, {tr.state} · Age {tr.age}
                        </span>
                        <span aria-hidden="true" className="text-slate-300">
                          ·
                        </span>
                        <StatusText status={tr.status} />
                      </div>

                      <div className="flex flex-wrap items-center gap-2 text-xs font-medium">
                        <span className="text-slate-600">
                          {tr.fromProgramName}
                        </span>
                        <ArrowRight
                          className="w-3.5 h-3.5 text-[#10B0E0]"
                          aria-hidden="true"
                        />
                        <span className="text-[#184078]">
                          {tr.toProgramName}
                        </span>
                        <span aria-hidden="true" className="text-slate-300">
                          ·
                        </span>
                        <span className="text-slate-500 font-normal">
                          Priority: {tr.priority}
                        </span>
                      </div>

                      <p className="text-xs text-slate-600">
                        {tr.eligibilityReason}
                      </p>
                    </div>

                    {!readOnly &&
                      (tr.status === 'Pending Review' ||
                        tr.status === 'Referred') && (
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          disabled={processingId === tr.id}
                          onClick={() => {
                            setEnrollingId(enrollingId === tr.id ? null : tr.id);
                            setCenterInput(
                              `Nirmaan ${tr.district || 'Regional'} Center`
                            );
                          }}
                          className="px-3.5 py-2 text-xs font-medium text-white bg-[#184078] hover:bg-[#12315C] rounded-lg cursor-pointer whitespace-nowrap"
                        >
                          Approve &amp; Enroll
                        </button>
                        {tr.status === 'Pending Review' && (
                          <button
                            type="button"
                            disabled={processingId === tr.id}
                            onClick={() => handleAction(tr, 'refer')}
                            className="px-3 py-2 text-xs font-medium text-slate-700 border border-slate-300 hover:bg-slate-100 rounded-lg cursor-pointer whitespace-nowrap"
                          >
                            Mark Referred
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={processingId === tr.id}
                          onClick={() => handleAction(tr, 'dismiss')}
                          className="px-3 py-2 text-xs font-medium text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-lg cursor-pointer whitespace-nowrap"
                        >
                          Dismiss
                        </button>
                      </div>
                    )}
                  </div>

                  {!readOnly && enrollingId === tr.id && (
                    <div className="mt-4 pt-4 border-t border-slate-200 flex flex-col sm:flex-row items-end gap-3">
                      <div className="flex-1 w-full">
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          Target Cohort
                        </label>
                        <input
                          type="text"
                          value={cohortInput}
                          onChange={(e) => setCohortInput(e.target.value)}
                          className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-md"
                        />
                      </div>
                      <div className="flex-1 w-full">
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          Training / Placement Center
                        </label>
                        <input
                          type="text"
                          value={centerInput}
                          onChange={(e) => setCenterInput(e.target.value)}
                          className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-md"
                        />
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => setEnrollingId(null)}
                          className="px-3 py-1.5 text-xs text-slate-600 hover:bg-slate-100 rounded-md cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          disabled={processingId === tr.id}
                          onClick={() => handleAction(tr, 'enroll')}
                          className="px-4 py-1.5 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-md cursor-pointer whitespace-nowrap"
                        >
                          {processingId === tr.id
                            ? 'Enrolling...'
                            : `Confirm ${tr.toProgramName} Enrollment`}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>

            <div className="px-4 py-3 border-t border-[#D0DCEB] bg-[#F4F8FC] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-[#2F496B]">
              <p className="tabular-nums">
                Showing <span className="font-semibold text-[#184078]">{startIdx}–{endIdx}</span> of{' '}
                <span className="font-semibold text-[#184078]">{total.toLocaleString()}</span> transitions
              </p>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => onPageChange(page - 1)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 font-medium border border-[#C2D2E6] bg-white hover:bg-[#E6EEF8] disabled:opacity-45 disabled:cursor-not-allowed rounded-md text-[#184078] cursor-pointer"
                >
                  <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Prev</span>
                </button>
                <span className="font-mono tabular-nums px-2">
                  Page {page} of {totalPages}
                </span>
                <button
                  type="button"
                  disabled={page >= totalPages}
                  onClick={() => onPageChange(page + 1)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 font-medium border border-[#C2D2E6] bg-white hover:bg-[#E6EEF8] disabled:opacity-45 disabled:cursor-not-allowed rounded-md text-[#184078] cursor-pointer"
                >
                  <span>Next</span>
                  <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
