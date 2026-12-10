import { ChevronLeft, ChevronRight, Search } from 'lucide-react';
import type { BeneficiarySummary, Program } from '../types.ts';
import { StatusText } from './StatusText.tsx';

interface BeneficiariesViewProps {
  beneficiaries: BeneficiarySummary[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  programs: Program[];
  districts: string[];
  search: string;
  stageFilter: string;
  statusFilter: string;
  districtFilter: string;
  loading: boolean;
  onSearchChange: (val: string) => void;
  onStageFilterChange: (val: string) => void;
  onStatusFilterChange: (val: string) => void;
  onDistrictFilterChange: (val: string) => void;
  onPageChange: (nextPage: number) => void;
  onSelectBeneficiary: (id: number) => void;
  onOpenRegister?: () => void;
  readOnly?: boolean;
  canRegister?: boolean;
}

export function BeneficiariesView({
  beneficiaries,
  total,
  page,
  pageSize,
  totalPages,
  programs,
  districts,
  search,
  stageFilter,
  statusFilter,
  districtFilter,
  loading,
  onSearchChange,
  onStageFilterChange,
  onStatusFilterChange,
  onDistrictFilterChange,
  onPageChange,
  onSelectBeneficiary,
  onOpenRegister,
  readOnly = false,
  canRegister = !readOnly,
}: BeneficiariesViewProps) {
  const stageOptions = ['All', ...programs.map((p) => p.name)];
  const startIdx = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const endIdx = Math.min(total, page * pageSize);

  return (
    <div className="space-y-4">
      {/* Filter Toolbar */}
      <div className="bg-white/95 border border-[#D0DCEB] rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 shadow-xs">
        <div className="relative flex-1 max-w-md">
          <Search
            className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2"
            aria-hidden="true"
          />
          <input
            type="text"
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search by name, Nirmaan ID (NRN-...), or district..."
            className="w-full pl-9 pr-3 py-2 text-sm border border-[#C2D2E6] rounded-lg bg-[#FAFBFD] focus:outline-none focus:border-[#184078]"
          />
        </div>

        <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2.5 sm:gap-3">
          <div
            className="flex items-center gap-1 p-1 bg-[#E6EEF8] rounded-lg overflow-x-auto no-scrollbar max-w-full"
            role="tablist"
            aria-label="Filter by lifecycle stage"
          >
            {stageOptions.map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => onStageFilterChange(st)}
                className={`px-3 py-1.5 min-h-[34px] text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  stageFilter === st
                    ? 'bg-white text-[#184078] shadow-xs'
                    : 'text-[#2F496B] hover:text-[#184078]'
                }`}
              >
                {st}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 sm:flex items-center gap-2">
            <select
              aria-label="Filter by status"
              value={statusFilter}
              onChange={(e) => onStatusFilterChange(e.target.value)}
              className="w-full sm:w-auto px-3 py-2 min-h-[38px] text-xs font-medium border border-[#C2D2E6] rounded-lg bg-white text-[#184078]"
            >
              <option value="All">All Statuses</option>
              <option value="Active">Active</option>
              <option value="Transition Ready">Transition Ready</option>
              <option value="Placed">Placed</option>
              <option value="Needs Follow-up">Needs Follow-up</option>
            </select>

            <select
              aria-label="Filter by district"
              value={districtFilter}
              onChange={(e) => onDistrictFilterChange(e.target.value)}
              className="w-full sm:w-auto px-3 py-2 min-h-[38px] text-xs font-medium border border-[#C2D2E6] rounded-lg bg-white text-[#184078]"
            >
              <option value="All">All Districts</option>
              {districts.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Registry Table */}
      <div className="bg-white/95 border border-[#D0DCEB] rounded-xl overflow-hidden shadow-xs">
        {loading ? (
          <div className="divide-y divide-slate-200">
            {[1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="h-12 px-4 flex items-center gap-4">
                <div className="h-3.5 w-28 bg-slate-200 rounded animate-pulse" />
                <div className="h-3.5 w-40 bg-slate-200 rounded animate-pulse" />
                <div className="h-3.5 flex-1 bg-slate-100 rounded animate-pulse" />
              </div>
            ))}
          </div>
        ) : beneficiaries.length === 0 ? (
          <div className="p-12 text-center">
            <h3 className="font-display text-base font-semibold text-slate-900">
              No matching beneficiary records
            </h3>
            <p className="text-sm text-slate-500 mt-1 mb-5">
              {canRegister
                ? 'Adjust your search or filters, or register a new child or youth into Nirmaan One.'
                : 'Adjust your search or filters to view matching records.'}
            </p>
            {canRegister && onOpenRegister && (
              <button
                type="button"
                onClick={onOpenRegister}
                className="px-4 py-2 text-xs font-medium text-white bg-[#184078] hover:bg-[#12315C] rounded-lg cursor-pointer"
              >
                Register First Beneficiary
              </button>
            )}
          </div>
        ) : (
          <>
            {/* Mobile Card List */}
            <div className="md:hidden divide-y divide-[#E2EAF4]">
              {beneficiaries.map((b) => (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => onSelectBeneficiary(b.id)}
                  className="w-full text-left p-4 hover:bg-[#F2F7FD] transition-colors space-y-2 cursor-pointer"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-semibold text-sm text-slate-900 truncate">
                        {b.fullName}
                      </p>
                      <p className="font-mono text-[11px] text-slate-500 tabular-nums">
                        {b.nirmaanId} · Age {b.age}
                      </p>
                      {b.donorName && (
                        <p className="text-[11px] text-[#184078] font-medium mt-0.5 truncate">
                          Donor: {b.donorName}
                        </p>
                      )}
                    </div>
                    <div className="flex flex-col items-end gap-1 shrink-0">
                      <StatusText status={b.status} />
                      {b.registrationStatus === 'Pending Approval' && (
                        <span className="px-1.5 py-0.5 text-[10px] font-medium bg-amber-100 text-amber-900 rounded">
                          Pending Approval
                        </span>
                      )}
                      {b.registrationStatus === 'Rejected' && (
                        <span className="px-1.5 py-0.5 text-[10px] font-medium bg-red-100 text-red-800 rounded">
                          Rejected
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="text-xs text-slate-600 flex flex-wrap gap-x-2 gap-y-0.5">
                    <span>
                      {b.district}, {b.state}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{b.educationLevel}</span>
                  </div>
                  <div className="flex items-center justify-between gap-2 text-xs pt-0.5">
                    <span className="text-slate-700 truncate">
                      {b.enrollments.length > 0
                        ? b.enrollments.map((e) => e.programName).join(' → ')
                        : b.currentStage}
                    </span>
                    <span className="font-medium text-[#184078] shrink-0">
                      View →
                    </span>
                  </div>
                </button>
              ))}
            </div>

            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#D0DCEB] text-xs font-medium text-[#2F496B] bg-[#EDF3FA]">
                    <th className="py-3 px-4">Nirmaan ID</th>
                    <th className="py-3 px-4">Beneficiary</th>
                    <th className="py-3 px-4 text-right">Age</th>
                    <th className="py-3 px-4">District</th>
                    <th className="py-3 px-4">Education</th>
                    <th className="py-3 px-4">Lifecycle Pathway</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Dossier</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2EAF4] text-xs">
                  {beneficiaries.map((b) => (
                    <tr
                      key={b.id}
                      onClick={() => onSelectBeneficiary(b.id)}
                      className="hover:bg-[#F2F7FD] transition-colors cursor-pointer"
                    >
                      <td className="py-2.5 px-4 font-mono text-slate-600 tabular-nums whitespace-nowrap">
                        {b.nirmaanId}
                      </td>
                      <td className="py-2.5 px-4 whitespace-nowrap">
                        <div>
                          <span className="font-medium text-slate-900">
                            {b.fullName}
                          </span>
                          {b.donorName && (
                            <p className="text-[11px] text-[#184078]">
                              Donor: {b.donorName}
                            </p>
                          )}
                        </div>
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono text-slate-700 tabular-nums whitespace-nowrap">
                        {b.age}
                      </td>
                      <td className="py-2.5 px-4 text-slate-600 whitespace-nowrap">
                        {b.district}, {b.state}
                      </td>
                      <td className="py-2.5 px-4 text-slate-600 whitespace-nowrap">
                        {b.educationLevel}
                      </td>
                      <td className="py-2.5 px-4 text-slate-700">
                        {b.enrollments.length > 0
                          ? b.enrollments.map((e) => e.programName).join(' → ')
                          : b.currentStage}
                      </td>
                      <td className="py-2.5 px-4 whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          <StatusText status={b.status} />
                          {b.registrationStatus === 'Pending Approval' && (
                            <span className="px-1.5 py-0.5 text-[10px] font-medium bg-amber-100 text-amber-900 rounded">
                              Pending Approval
                            </span>
                          )}
                          {b.registrationStatus === 'Rejected' && (
                            <span className="px-1.5 py-0.5 text-[10px] font-medium bg-red-100 text-red-800 rounded">
                              Rejected
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-2.5 px-4 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onSelectBeneficiary(b.id);
                          }}
                          className="text-xs font-medium text-[#184078] hover:text-[#10B0E0] cursor-pointer"
                        >
                          View Journey
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Pagination Footer */}
            <div className="px-4 py-3 border-t border-[#D0DCEB] bg-[#F4F8FC] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-[#2F496B]">
              <p className="tabular-nums">
                Showing <span className="font-semibold text-[#184078]">{startIdx}–{endIdx}</span> of{' '}
                <span className="font-semibold text-[#184078]">{total.toLocaleString()}</span> records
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
