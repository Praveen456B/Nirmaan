import { ArrowRight } from 'lucide-react';
import type {
  BeneficiarySummary,
  Program,
  RegistrySummary,
  TransitionRecommendation,
} from '../types.ts';
import { BeneficiariesView } from './BeneficiariesView.tsx';
import { StatusText } from './StatusText.tsx';

interface RegistryDashboardViewProps {
  summary: RegistrySummary | null;
  beneficiaries: BeneficiarySummary[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  programs: Program[];
  transitions: TransitionRecommendation[];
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
  onNavigateTransitions: () => void;
  onOpenRegister: () => void;
}

export function RegistryDashboardView({
  summary,
  beneficiaries,
  total,
  page,
  pageSize,
  totalPages,
  programs,
  transitions,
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
  onNavigateTransitions,
  onOpenRegister,
}: RegistryDashboardViewProps) {
  return (
    <div className="space-y-6">
      <div className="bg-white/95 border border-[#D0DCEB] rounded-xl px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
        <div>
          <p className="text-xs font-semibold text-[#0B8AB3]">
            Registry Operations Workspace
          </p>
          <p className="text-xs text-slate-600 mt-0.5">
            Search the shared organization-wide registry, register new beneficiaries (submitted for Admin approval), and inspect dossiers in read-only mode.
          </p>
        </div>
        <button
          type="button"
          onClick={onNavigateTransitions}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#184078] hover:text-[#10B0E0] whitespace-nowrap cursor-pointer shrink-0"
        >
          <span>View transition queue ({transitions.length})</span>
          <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-gradient-to-br from-white via-[#F4F8FD] to-[#E6EFFA] border border-[#C6D6EC] rounded-xl p-5 shadow-xs">
          <p className="text-xs font-medium text-[#2F496B]">
            Shared Registry Records
          </p>
          <p className="font-display text-2xl font-bold text-[#184078] mt-1.5 tabular-nums">
            {summary?.totalBeneficiaries ?? total}
          </p>
          <p className="text-xs text-[#4C6484] mt-1">
            Across {summary?.districts.length ?? 0} districts
          </p>
        </div>

        <div className="bg-gradient-to-br from-white via-[#F2FAFE] to-[#E0F4FC] border border-[#BAE3F5] rounded-xl p-5 shadow-xs">
          <p className="text-xs font-medium text-[#0B6687]">
            Active Enrollments
          </p>
          <p className="font-display text-2xl font-bold text-[#0B8AB3] mt-1.5 tabular-nums">
            {summary?.activeCount ?? 0}
          </p>
          <p className="text-xs text-[#477A91] mt-1">
            Currently in active program cohorts
          </p>
        </div>

        <div className="bg-gradient-to-br from-white via-[#FFFDF5] to-[#FEF3D1] border border-[#F5DAA0] rounded-xl p-5 shadow-xs">
          <p className="text-xs font-medium text-[#8C6100]">
            Transition Ready
          </p>
          <p className="font-display text-2xl font-bold text-[#B37A00] mt-1.5 tabular-nums">
            {summary?.transitionReadyCount ?? 0}
          </p>
          <p className="text-xs text-[#946B14] mt-1">
            Awaiting admin review &amp; enrollment
          </p>
        </div>

        <div className="bg-gradient-to-br from-white via-[#F4FBF4] to-[#E3F5E3] border border-[#BFE2BF] rounded-xl p-5 shadow-xs">
          <p className="text-xs font-medium text-[#2D6E2D]">
            Placed Beneficiaries
          </p>
          <p className="font-display text-2xl font-bold text-[#3B873B] mt-1.5 tabular-nums">
            {summary?.placedCount ?? 0}
          </p>
          <p className="text-xs text-[#3C7B3C] mt-1">
            Completed formal career placement
          </p>
        </div>
      </div>

      {transitions.length > 0 && (
        <div className="bg-white/95 border border-[#D0DCEB] rounded-xl overflow-hidden shadow-xs">
          <div className="px-5 py-3.5 border-b border-[#D0DCEB] bg-[#F4F8FC] flex items-center justify-between">
            <h2 className="font-display text-sm font-semibold text-[#184078]">
              Recent Transition Recommendations (Read-Only)
            </h2>
            <button
              type="button"
              onClick={onNavigateTransitions}
              className="text-xs font-medium text-[#184078] hover:text-[#10B0E0] cursor-pointer"
            >
              Open transition list
            </button>
          </div>
          <div className="divide-y divide-[#E2EAF4]">
            {transitions.slice(0, 4).map((tr) => (
              <div
                key={tr.id}
                onClick={() => onSelectBeneficiary(tr.beneficiaryId)}
                className="px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 hover:bg-[#F2F7FD] cursor-pointer text-xs"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-slate-900">
                    {tr.fullName}
                  </span>
                  <span className="font-mono text-slate-500">{tr.nirmaanId}</span>
                  <span className="text-slate-500">
                    {tr.fromProgramName} → {tr.toProgramName}
                  </span>
                </div>
                <StatusText status={tr.status} />
              </div>
            ))}
          </div>
        </div>
      )}

      <BeneficiariesView
        beneficiaries={beneficiaries}
        total={total}
        page={page}
        pageSize={pageSize}
        totalPages={totalPages}
        programs={programs}
        districts={summary?.districts || []}
        search={search}
        stageFilter={stageFilter}
        statusFilter={statusFilter}
        districtFilter={districtFilter}
        loading={loading}
        onSearchChange={onSearchChange}
        onStageFilterChange={onStageFilterChange}
        onStatusFilterChange={onStatusFilterChange}
        onDistrictFilterChange={onDistrictFilterChange}
        onPageChange={onPageChange}
        onSelectBeneficiary={onSelectBeneficiary}
        onOpenRegister={onOpenRegister}
        readOnly
        canRegister
      />
    </div>
  );
}
