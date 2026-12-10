import { ArrowRight } from 'lucide-react';
import type {
  BeneficiarySummary,
  ReportingSummary,
  TransitionRecommendation,
} from '../types.ts';
import {
  BeneficiariesInScopeIcon,
  CrossProgramRetentionIcon,
  PendingReviewsIcon,
  TransitionsEnrolledIcon,
} from './FieldTransitionIcons.tsx';
import { StatusText } from './StatusText.tsx';

interface OverviewViewProps {
  report: ReportingSummary | null;
  transitions: TransitionRecommendation[];
  beneficiaries: BeneficiarySummary[];
  loading: boolean;
  onSelectBeneficiary: (id: number) => void;
  onNavigate: (tab: 'beneficiaries' | 'transitions' | 'reports' | 'programs') => void;
}

const STAGE_BAR_COLORS = [
  'bg-[#184078]',
  'bg-[#F8B810]',
  'bg-[#E02028]',
  'bg-[#48A048]',
];

export function OverviewView({
  report,
  transitions,
  beneficiaries,
  loading,
  onSelectBeneficiary,
  onNavigate,
}: OverviewViewProps) {
  if (loading || !report) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="h-24 bg-white/80 border border-[#D0DCEB] rounded-xl animate-pulse"
            />
          ))}
        </div>
        <div className="h-72 bg-white/80 border border-[#D0DCEB] rounded-xl animate-pulse" />
      </div>
    );
  }

  const pendingTransitions = transitions.filter(
    (t) => t.status === 'Pending Review' || t.status === 'Referred'
  );
  const maxEnrollments = Math.max(
    1,
    ...report.programBreakdown.map((p) => p.totalEnrollments)
  );
  const multiPct =
    report.kpis.totalBeneficiaries > 0
      ? Math.round(
          (report.kpis.multiProgramBeneficiaries /
            report.kpis.totalBeneficiaries) *
            100
        )
      : 0;

  return (
    <div className="space-y-6">
      {/* 4-Column Tinted KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-gradient-to-br from-white via-[#F4F8FD] to-[#E6EFFA] border border-[#C6D6EC] rounded-xl p-5 shadow-xs flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-medium text-[#2F496B]">
              Unified Beneficiaries
            </p>
            <p className="font-display text-2xl font-bold text-[#184078] mt-1.5 tabular-nums">
              {report.kpis.totalBeneficiaries}
            </p>
            <p className="text-xs text-[#4C6484] mt-1">
              Active across {report.districts.length} districts
            </p>
          </div>
          <BeneficiariesInScopeIcon className="w-11 h-11 shrink-0" />
        </div>

        <div className="bg-gradient-to-br from-white via-[#F2FAFE] to-[#E0F4FC] border border-[#BAE3F5] rounded-xl p-5 shadow-xs flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-medium text-[#0B6687]">
              Multi-Program Journeys
            </p>
            <p className="font-display text-2xl font-bold text-[#0B8AB3] mt-1.5 tabular-nums">
              {report.kpis.multiProgramBeneficiaries}
              <span className="text-sm font-normal text-[#477A91] ml-1.5">
                ({multiPct}%)
              </span>
            </p>
            <p className="text-xs text-[#477A91] mt-1">
              Enrolled in 2 or more Nirmaan stages
            </p>
          </div>
          <CrossProgramRetentionIcon className="w-11 h-11 shrink-0" />
        </div>

        <div className="bg-gradient-to-br from-white via-[#FFFDF5] to-[#FEF3D1] border border-[#F5DAA0] rounded-xl p-5 shadow-xs flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-medium text-[#8C6100]">
              Transition Ready Queue
            </p>
            <p className="font-display text-2xl font-bold text-[#B37A00] mt-1.5 tabular-nums">
              {report.kpis.pendingReviews}
            </p>
            <p className="text-xs text-[#946B14] mt-1">
              Eligible for next intervention stage
            </p>
          </div>
          <PendingReviewsIcon className="w-11 h-11 shrink-0" />
        </div>

        <div className="bg-gradient-to-br from-white via-[#F4FBF4] to-[#E3F5E3] border border-[#BFE2BF] rounded-xl p-5 shadow-xs flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-medium text-[#2D6E2D]">
              Placed in Formal Careers
            </p>
            <p className="font-display text-2xl font-bold text-[#3B873B] mt-1.5 tabular-nums">
              {report.kpis.placedBeneficiaries}
            </p>
            <p className="text-xs text-[#3C7B3C] mt-1">
              Verified Impact Hiring outcomes
            </p>
          </div>
          <TransitionsEnrolledIcon className="w-11 h-11 shrink-0" />
        </div>
      </div>

      {/* Main Split: Program Lifecycle Funnel + Priority Transitions */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 bg-white/95 border border-[#D0DCEB] rounded-xl p-6 shadow-xs">
          <div className="flex items-center justify-between mb-5">
            <div>
              <h2 className="font-display text-base font-semibold text-[#184078]">
                Lifecycle Stage Funnel
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Enrollments and completions across Nirmaan interventions
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('programs')}
              className="text-xs font-medium text-[#184078] hover:text-[#10B0E0] cursor-pointer whitespace-nowrap"
            >
              View programs
            </button>
          </div>

          <div className="space-y-4">
            {report.programBreakdown.map((prog, index) => {
              const widthPct = Math.max(
                10,
                Math.round((prog.totalEnrollments / maxEnrollments) * 100)
              );
              const barColor =
                STAGE_BAR_COLORS[index % STAGE_BAR_COLORS.length];
              return (
                <div key={prog.programId} className="space-y-1.5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-0.5 text-xs">
                    <span className="font-medium text-slate-900">
                      0{prog.stageOrder}. {prog.name}
                    </span>
                    <span className="font-mono text-[11px] sm:text-xs text-slate-600 tabular-nums">
                      {prog.totalEnrollments} total · {prog.active} active ·{' '}
                      {prog.completed} completed
                    </span>
                  </div>
                  <div className="w-full h-2.5 bg-[#E6EEF8] rounded-md overflow-hidden">
                    <div
                      className={`h-full ${barColor} rounded-md transition-all`}
                      style={{ width: `${widthPct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-7 bg-white/95 border border-[#D0DCEB] rounded-xl overflow-hidden flex flex-col shadow-xs">
          <div className="flex items-center justify-between px-6 py-4 border-b border-[#D0DCEB] bg-[#F4F8FC]">
            <div>
              <h2 className="font-display text-base font-semibold text-[#184078]">
                Actionable Next-Stage Transitions
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Beneficiaries who exited a program and qualify for the next tier
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('transitions')}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#184078] hover:text-[#10B0E0] cursor-pointer whitespace-nowrap"
            >
              <span>Open queue</span>
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>

          {pendingTransitions.length === 0 ? (
            <div className="p-8 text-center">
              <p className="text-sm text-slate-600">
                All transition recommendations have been reviewed.
              </p>
            </div>
          ) : (
            <>
              <div className="md:hidden divide-y divide-[#E2EAF4]">
                {pendingTransitions.slice(0, 5).map((tr) => (
                  <button
                    key={tr.id}
                    type="button"
                    onClick={() => onSelectBeneficiary(tr.beneficiaryId)}
                    className="w-full text-left p-4 hover:bg-[#F2F7FD] transition-colors space-y-1.5 cursor-pointer"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-slate-900 text-sm">
                        {tr.fullName}
                      </span>
                      <StatusText status={tr.status} />
                    </div>
                    <p className="font-mono text-[11px] text-slate-500 tabular-nums">
                      {tr.nirmaanId} · {tr.district}
                    </p>
                    <div className="flex items-center justify-between gap-2 text-xs pt-0.5">
                      <span className="text-slate-600">
                        {tr.fromProgramName} →{' '}
                        <span className="font-medium text-[#184078]">
                          {tr.toProgramName}
                        </span>
                      </span>
                      <span className="font-medium text-[#184078] shrink-0">
                        Review
                      </span>
                    </div>
                  </button>
                ))}
              </div>

              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[#D0DCEB] text-xs font-medium text-[#2F496B] bg-[#EDF3FA]">
                      <th className="py-2.5 px-4">Beneficiary</th>
                      <th className="py-2.5 px-4">Eligible Pathway</th>
                      <th className="py-2.5 px-4">State</th>
                      <th className="py-2.5 px-4 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2EAF4] text-sm">
                    {pendingTransitions.slice(0, 5).map((tr) => (
                      <tr
                        key={tr.id}
                        className="hover:bg-[#F2F7FD] transition-colors"
                      >
                        <td className="py-2.5 px-4">
                          <p className="font-medium text-slate-900 text-xs">
                            {tr.fullName}
                          </p>
                          <p className="font-mono text-xs text-slate-500 tabular-nums">
                            {tr.nirmaanId} · {tr.district}
                          </p>
                        </td>
                        <td className="py-2.5 px-4 text-xs text-slate-700">
                          <span className="text-slate-500">
                            {tr.fromProgramName}
                          </span>
                          <span className="mx-1.5 text-slate-400">→</span>
                          <span className="font-medium text-[#184078]">
                            {tr.toProgramName}
                          </span>
                        </td>
                        <td className="py-2.5 px-4">
                          <StatusText status={tr.status} />
                        </td>
                        <td className="py-2.5 px-4 text-right">
                          <button
                            type="button"
                            onClick={() => onSelectBeneficiary(tr.beneficiaryId)}
                            className="text-xs font-medium text-[#184078] hover:text-[#10B0E0] cursor-pointer whitespace-nowrap"
                          >
                            Review
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Recent Multi-Program Beneficiaries Snapshot */}
      <div className="bg-white/95 border border-[#D0DCEB] rounded-xl overflow-hidden shadow-xs">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#D0DCEB] bg-[#F4F8FC]">
          <div>
            <h2 className="font-display text-base font-semibold text-[#184078]">
              Recent Beneficiary Journeys
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Unified cross-program records sorted by most recent lifecycle update
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('beneficiaries')}
            className="text-xs font-medium text-[#184078] hover:text-[#10B0E0] cursor-pointer whitespace-nowrap"
          >
            All beneficiaries
          </button>
        </div>

        <div className="md:hidden divide-y divide-[#E2EAF4]">
          {beneficiaries.slice(0, 6).map((b) => (
            <button
              key={b.id}
              type="button"
              onClick={() => onSelectBeneficiary(b.id)}
              className="w-full text-left p-4 hover:bg-[#F2F7FD] transition-colors space-y-1.5 cursor-pointer"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-medium text-slate-900 text-sm">
                  {b.fullName}
                </span>
                <StatusText status={b.status} />
              </div>
              <p className="font-mono text-[11px] text-slate-500 tabular-nums">
                {b.nirmaanId} · {b.district}, {b.state}
              </p>
              <p className="text-xs text-slate-600">
                {b.enrollments.length > 0
                  ? b.enrollments.map((e) => e.programName).join(' → ')
                  : b.currentStage}
              </p>
            </button>
          ))}
        </div>

        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#D0DCEB] text-xs font-medium text-[#2F496B] bg-[#EDF3FA]">
                <th className="py-2.5 px-4">Nirmaan ID</th>
                <th className="py-2.5 px-4">Name</th>
                <th className="py-2.5 px-4">Location</th>
                <th className="py-2.5 px-4">Program History</th>
                <th className="py-2.5 px-4">Current Stage</th>
                <th className="py-2.5 px-4">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2EAF4] text-xs">
              {beneficiaries.slice(0, 6).map((b) => (
                <tr
                  key={b.id}
                  onClick={() => onSelectBeneficiary(b.id)}
                  className="hover:bg-[#F2F7FD] transition-colors cursor-pointer"
                >
                  <td className="py-2.5 px-4 font-mono text-slate-600 tabular-nums whitespace-nowrap">
                    {b.nirmaanId}
                  </td>
                  <td className="py-2.5 px-4 font-medium text-slate-900 whitespace-nowrap">
                    {b.fullName}
                  </td>
                  <td className="py-2.5 px-4 text-slate-600 whitespace-nowrap">
                    {b.district}, {b.state}
                  </td>
                  <td className="py-2.5 px-4 text-slate-600">
                    {b.enrollments.map((e) => e.programName).join(' → ')}
                  </td>
                  <td className="py-2.5 px-4 font-medium text-slate-800 whitespace-nowrap">
                    {b.currentStage}
                  </td>
                  <td className="py-2.5 px-4 whitespace-nowrap">
                    <StatusText status={b.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
