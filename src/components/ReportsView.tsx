import { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowDownUp,
  ArrowUpRight,
  Briefcase,
  Calendar,
  Download,
  Filter,
  Printer,
  RotateCcw,
  Users,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { apiDownloadCsv, apiFetch } from '../lib/api.ts';
import type { Program, ReportingSummary } from '../types.ts';
import {
  BeneficiariesInScopeIcon,
  CrossProgramRetentionIcon,
  PendingReviewsIcon,
  TransitionsEnrolledIcon,
} from './FieldTransitionIcons.tsx';
import IndiaDistrictMap from './IndiaDistrictMap.tsx';

interface ReportsViewProps {
  programs: Program[];
  onNavigateToBeneficiaries?: (filters: {
    status?: string;
    district?: string;
    stage?: string;
  }) => void;
}

const LIFECYCLE_STATUSES = [
  'All',
  'Active',
  'Transition Ready',
  'Placed',
  'Needs Follow-up',
];

function formatMonthLabel(ym: string): string {
  if (!ym || !/^\d{4}-\d{2}$/.test(ym)) return ym;
  const [y, m] = ym.split('-').map(Number);
  const date = new Date(y, m - 1, 1);
  return date.toLocaleDateString('en-IN', { month: 'short', year: '2-digit' });
}

function EmptyChartState({ message }: { message: string }) {
  return (
    <div className="h-[260px] flex flex-col items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50/50 px-6 text-center">
      <p className="text-xs font-medium text-slate-500">{message}</p>
    </div>
  );
}

export function ReportsView({
  programs,
  onNavigateToBeneficiaries,
}: ReportsViewProps) {
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [stateFilter, setStateFilter] = useState('All');
  const [districtFilter, setDistrictFilter] = useState('All');
  const [stageFilter, setStageFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');

  const [stateSortDesc, setStateSortDesc] = useState(true);

  const [report, setReport] = useState<ReportingSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const hasActiveFilters = Boolean(
    dateFrom ||
      dateTo ||
      stateFilter !== 'All' ||
      districtFilter !== 'All' ||
      stageFilter !== 'All' ||
      statusFilter !== 'All'
  );

  const handleResetFilters = () => {
    setDateFrom('');
    setDateTo('');
    setStateFilter('All');
    setDistrictFilter('All');
    setStageFilter('All');
    setStatusFilter('All');
  };

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      setError(null);
      try {
        const params = new URLSearchParams();
        if (stateFilter !== 'All') params.set('state', stateFilter);
        if (districtFilter !== 'All') params.set('district', districtFilter);
        if (stageFilter !== 'All') params.set('stage', stageFilter);
        if (statusFilter !== 'All') params.set('status', statusFilter);
        if (dateFrom) params.set('dateFrom', dateFrom);
        if (dateTo) params.set('dateTo', dateTo);

        const data = await apiFetch<ReportingSummary>(
          `/api/reports/summary?${params.toString()}`
        );
        if (active) setReport(data);
      } catch (err: unknown) {
        if (active) {
          setError(
            err instanceof Error ? err.message : 'Unable to load report.'
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [stateFilter, districtFilter, stageFilter, statusFilter, dateFrom, dateTo]);

  const handleExportCsv = async () => {
    setExporting(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (stateFilter !== 'All') params.set('state', stateFilter);
      if (districtFilter !== 'All') params.set('district', districtFilter);
      if (stageFilter !== 'All') params.set('stage', stageFilter);
      if (statusFilter !== 'All') params.set('status', statusFilter);
      if (dateFrom) params.set('dateFrom', dateFrom);
      if (dateTo) params.set('dateTo', dateTo);

      await apiDownloadCsv(
        `/api/reports/export.csv?${params.toString()}`,
        `nirmaan-lifecycle-report-${new Date().toISOString().slice(0, 10)}.csv`
      );
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'CSV export failed.');
    } finally {
      setExporting(false);
    }
  };

  // Available districts narrowed cleanly by selected State filter
  const availableDistricts = useMemo(() => {
    if (!report) return [];
    if (stateFilter === 'All') return report.districts;
    const matched = (report.districtOptions || [])
      .filter((row) => row.state === stateFilter && row.district.trim() !== '')
      .map((row) => row.district);
    return Array.from(new Set(matched)).sort();
  }, [report, stateFilter]);

  const handleStateFilterChange = (nextState: string) => {
    setStateFilter(nextState);
    if (nextState !== 'All' && report?.districtOptions) {
      const stillValid = report.districtOptions.some(
        (d) => d.state === nextState && d.district === districtFilter
      );
      if (!stillValid) setDistrictFilter('All');
    }
  };

  // Lifecycle distribution slice data
  const lifecyclePieData = useMemo(() => {
    if (!report) return [];
    const total = report.kpis.totalBeneficiaries || 0;
    const raw = [
      {
        name: 'Active',
        value: report.kpis.activeBeneficiaries,
        color: '#10B0E0',
      },
      {
        name: 'Transition Ready',
        value: report.kpis.transitionReady,
        color: '#F8B810',
      },
      {
        name: 'Placed',
        value: report.kpis.placedBeneficiaries,
        color: '#48A048',
      },
      {
        name: 'Needs Follow-up',
        value: report.kpis.needsFollowUpBeneficiaries,
        color: '#E02028',
      },
    ];
    return raw.map((item) => ({
      ...item,
      pct: total > 0 ? Math.round((item.value / total) * 1000) / 10 : 0,
    }));
  }, [report]);

  const hasLifecycleData = useMemo(
    () => lifecyclePieData.some((item) => item.value > 0),
    [lifecyclePieData]
  );

  // State-wise distribution sorted asc/desc
  const sortedStateData = useMemo(() => {
    if (!report) return [];
    const copy = (report.stateBreakdown || []).map((row) => ({
      state: row.state || 'Unspecified',
      total: row.total,
      active: row.active,
      transitionReady: row.transitionReady,
      placed: row.placed,
      needsFollowUp: row.needsFollowUp,
    }));
    copy.sort((a, b) => (stateSortDesc ? b.total - a.total : a.total - b.total));
    return copy;
  }, [report, stateSortDesc]);

  // Monthly registration series with formatted labels
  const registrationChartData = useMemo(() => {
    if (!report) return [];
    return (report.monthlyRegistrations || []).map((row) => ({
      month: row.month,
      label: formatMonthLabel(row.month),
      registrations: row.count,
    }));
  }, [report]);

  // Program distribution comparing unique beneficiaries vs enrollment records
  const programChartData = useMemo(() => {
    if (!report) return [];
    return report.programBreakdown.map((p) => ({
      name: p.name.length > 18 ? `${p.name.slice(0, 16)}…` : p.name,
      fullName: p.name,
      uniqueBeneficiaries: p.uniqueBeneficiaries,
      totalEnrollments: p.totalEnrollments,
      placed: p.placed,
    }));
  }, [report]);

  // Monthly placements series
  const placementChartData = useMemo(() => {
    if (!report) return [];
    return (report.monthlyPlacements || []).map((row) => ({
      month: row.month,
      label: formatMonthLabel(row.month),
      placements: row.count,
    }));
  }, [report]);

  const placementRatePct = useMemo(() => {
    if (!report || report.kpis.totalBeneficiaries <= 0) return 0;
    return (
      Math.round(
        (report.kpis.placedBeneficiaries / report.kpis.totalBeneficiaries) * 1000
      ) / 10
    );
  }, [report]);

  const kpiCards = useMemo(() => {
    if (!report) return [];
    return [
      {
        label: 'Total',
        subtitle: 'Registered beneficiaries',
        value: report.kpis.totalBeneficiaries,
        statusTarget: 'All',
        icon: Users,
        cardClass: 'from-white to-[#EEF4FA] border-[#C6D6EC]',
        iconBg: 'bg-[#184078] text-white',
        valueColor: 'text-[#184078]',
      },
      {
        label: 'Active',
        subtitle: 'Currently enrolled in programs',
        value: report.kpis.activeBeneficiaries,
        statusTarget: 'Active',
        icon: Activity,
        cardClass: 'from-white to-[#E6F7FD] border-[#BAE6FD]',
        iconBg: 'bg-[#10B0E0] text-white',
        valueColor: 'text-[#0284C7]',
      },
      {
        label: 'Transition Ready',
        subtitle: 'Ready for next lifecycle stage',
        value: report.kpis.transitionReady,
        statusTarget: 'Transition Ready',
        icon: ArrowUpRight,
        cardClass: 'from-white to-[#FEF6DB] border-[#F7DE99]',
        iconBg: 'bg-[#F8B810] text-[#0D2448]',
        valueColor: 'text-[#B37A00]',
      },
      {
        label: 'Placed',
        subtitle: 'Secured career placements',
        value: report.kpis.placedBeneficiaries,
        statusTarget: 'Placed',
        icon: Briefcase,
        cardClass: 'from-white to-[#E8F6E8] border-[#BFE2BF]',
        iconBg: 'bg-[#48A048] text-white',
        valueColor: 'text-[#3B873B]',
      },
      {
        label: 'Needs Follow-up',
        subtitle: 'Requiring intervention support',
        value: report.kpis.needsFollowUpBeneficiaries,
        statusTarget: 'Needs Follow-up',
        icon: AlertTriangle,
        cardClass: 'from-white to-[#FDECEC] border-[#F5BDBE]',
        iconBg: 'bg-[#E02028] text-white',
        valueColor: 'text-[#C81E25]',
      },
    ];
  }, [report]);

  return (
    <div className="space-y-6">
      {/* Page Title & Export Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 no-print">
        <div>
          <h1 className="font-display text-xl sm:text-2xl font-bold text-[#0D2448]">
            Analytics &amp; Geographical Impact Reports
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Real-time unique beneficiary tracking, district footprint across India, and lifecycle outcomes
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg cursor-pointer whitespace-nowrap shadow-2xs"
          >
            <Printer className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Print Report</span>
          </button>
          <button
            type="button"
            disabled={exporting}
            onClick={handleExportCsv}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#184078] hover:bg-[#12315C] disabled:opacity-50 rounded-lg cursor-pointer whitespace-nowrap shadow-2xs"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{exporting ? 'Exporting CSV...' : 'Export CSV'}</span>
          </button>
        </div>
      </div>

      {/* Common Filters Bar */}
      <div className="bg-white/95 border border-[#D0DCEB] rounded-xl p-4 shadow-xs no-print space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#184078]">
            <Filter className="w-3.5 h-3.5 text-[#10B0E0]" />
            Report Filters
          </div>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={handleResetFilters}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#184078] hover:text-[#10B0E0] cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset All Filters
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3">
          <div>
            <label className="flex items-center gap-1 text-[11px] font-semibold text-slate-500 mb-1">
              <Calendar className="w-3 h-3" /> Registered From
            </label>
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="w-full px-2.5 py-1.5 text-xs font-medium border border-slate-300 rounded-lg bg-white text-slate-800 focus:outline-none focus:border-[#10B0E0]"
            />
          </div>

          <div>
            <label className="flex items-center gap-1 text-[11px] font-semibold text-slate-500 mb-1">
              <Calendar className="w-3 h-3" /> Registered To
            </label>
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="w-full px-2.5 py-1.5 text-xs font-medium border border-slate-300 rounded-lg bg-white text-slate-800 focus:outline-none focus:border-[#10B0E0]"
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">
              State / UT
            </label>
            <select
              value={stateFilter}
              onChange={(e) => handleStateFilterChange(e.target.value)}
              className="w-full px-2.5 py-1.5 text-xs font-medium border border-slate-300 rounded-lg bg-white text-slate-800 focus:outline-none focus:border-[#10B0E0]"
            >
              <option value="All">All States</option>
              {(report?.states || []).map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">
              District
            </label>
            <select
              value={districtFilter}
              onChange={(e) => setDistrictFilter(e.target.value)}
              className="w-full px-2.5 py-1.5 text-xs font-medium border border-slate-300 rounded-lg bg-white text-slate-800 focus:outline-none focus:border-[#10B0E0]"
            >
              <option value="All">All Districts</option>
              {availableDistricts.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">
              Program / Intervention
            </label>
            <select
              value={stageFilter}
              onChange={(e) => setStageFilter(e.target.value)}
              className="w-full px-2.5 py-1.5 text-xs font-medium border border-slate-300 rounded-lg bg-white text-slate-800 focus:outline-none focus:border-[#10B0E0]"
            >
              <option value="All">All Programs</option>
              {programs.map((p) => (
                <option key={p.id} value={p.name}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">
              Lifecycle Status
            </label>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="w-full px-2.5 py-1.5 text-xs font-medium border border-slate-300 rounded-lg bg-white text-slate-800 focus:outline-none focus:border-[#10B0E0]"
            >
              {LIFECYCLE_STATUSES.map((st) => (
                <option key={st} value={st}>
                  {st === 'All' ? 'All Statuses' : st}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {error && (
        <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-4 py-3">
          {error}
        </div>
      )}

      {loading && !report ? (
        <div className="space-y-4">
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
            {[1, 2, 3, 4, 5].map((n) => (
              <div
                key={n}
                className="h-24 bg-white border border-slate-200 rounded-xl animate-pulse"
              />
            ))}
          </div>
          <div className="h-[460px] bg-white border border-slate-200 rounded-xl animate-pulse" />
        </div>
      ) : report ? (
        <>
          {/* 5 Primary KPI Cards */}
          <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-3 sm:gap-4">
            {kpiCards.map((card) => {
              const Icon = card.icon;
              return (
                <button
                  key={card.label}
                  type="button"
                  onClick={() =>
                    onNavigateToBeneficiaries?.({
                      status: card.statusTarget,
                      district: districtFilter,
                      stage: stageFilter,
                    })
                  }
                  className={`group text-left bg-gradient-to-br ${card.cardClass} border rounded-xl p-4 shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#10B0E0]/40`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-xs font-semibold text-slate-600">
                        {card.label}
                      </p>
                      <p
                        className={`font-display text-2xl sm:text-3xl font-bold ${card.valueColor} mt-1 tabular-nums`}
                      >
                        {card.value}
                      </p>
                    </div>
                    <span
                      className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${card.iconBg} shadow-2xs transition-transform duration-200 group-hover:scale-105`}
                    >
                      <Icon className="w-4 h-4" />
                    </span>
                  </div>
                  <div className="mt-2.5 flex items-center justify-between gap-1 text-[11px] text-slate-500">
                    <span className="truncate">{card.subtitle}</span>
                    {onNavigateToBeneficiaries && (
                      <span className="opacity-0 group-hover:opacity-100 transition-opacity font-semibold text-[#184078] shrink-0">
                        View →
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          {/* 4-Card Field Transition & Retention Summary with Custom Icons */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            <div className="bg-gradient-to-br from-white to-[#EEF6FF] border border-[#C6DDF7] rounded-xl p-4 shadow-xs flex items-center justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-[#184078]">
                  Beneficiaries in Scope
                </p>
                <p className="font-display text-2xl font-bold text-[#0A8BF2] mt-1 tabular-nums">
                  {report.kpis.totalBeneficiaries}
                </p>
              </div>
              <BeneficiariesInScopeIcon className="w-11 h-11 shrink-0" />
            </div>

            <div className="bg-gradient-to-br from-white to-[#EEFAEF] border border-[#BFE8C7] rounded-xl p-4 shadow-xs flex items-center justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-[#1F5C2E]">
                  Cross-Program Retention
                </p>
                <p className="font-display text-2xl font-bold text-[#389B35] mt-1 tabular-nums">
                  {report.kpis.multiProgramBeneficiaries}
                </p>
              </div>
              <CrossProgramRetentionIcon className="w-11 h-11 shrink-0" />
            </div>

            <div className="bg-gradient-to-br from-white to-[#F3F0FF] border border-[#D4C8FA] rounded-xl p-4 shadow-xs flex items-center justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-[#2E2578]">
                  Transitions Enrolled
                </p>
                <p className="font-display text-2xl font-bold text-[#5E47C9] mt-1 tabular-nums">
                  {report.kpis.completedTransitions}
                </p>
              </div>
              <TransitionsEnrolledIcon className="w-11 h-11 shrink-0" />
            </div>

            <div className="bg-gradient-to-br from-white to-[#FFF7E8] border border-[#F5DAA0] rounded-xl p-4 shadow-xs flex items-center justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-[#7A3508]">
                  Pending Reviews
                </p>
                <p className="font-display text-2xl font-bold text-[#CF4300] mt-1 tabular-nums">
                  {report.kpis.pendingReviews}
                </p>
              </div>
              <PendingReviewsIcon className="w-11 h-11 shrink-0" />
            </div>
          </div>

          {/* Interactive India District-Wise Beneficiary Map */}
          <IndiaDistrictMap
            districtBreakdown={report.districtBreakdown}
            unmappedGeographyCount={report.kpis.unmappedGeographyCount}
            selectedStateFilter={stateFilter}
            onFocusState={(nextState) => handleStateFilterChange(nextState)}
            onInspectDistrictBeneficiaries={
              onNavigateToBeneficiaries
                ? (districtName) =>
                    onNavigateToBeneficiaries({
                      district: districtName,
                      stage: stageFilter,
                      status: statusFilter,
                    })
                : undefined
            }
          />

          {/* Analytics Graphs Grid: Row 1 (Lifecycle Donut + State Horizontal Bar) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* A. Beneficiary Lifecycle Distribution */}
            <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 shadow-xs flex flex-col justify-between">
              <div>
                <h3 className="font-display text-base font-bold text-[#0D2448]">
                  Beneficiary Lifecycle Distribution
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Unique beneficiaries categorized by current lifecycle status
                </p>
              </div>

              {!hasLifecycleData ? (
                <div className="mt-4">
                  <EmptyChartState message="No beneficiaries match the selected filter criteria." />
                </div>
              ) : (
                <div className="mt-3 flex flex-col sm:flex-row lg:flex-col xl:flex-row items-center gap-4">
                  <div className="w-full sm:w-1/2 lg:w-full xl:w-1/2 h-[230px]">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={lifecyclePieData}
                          dataKey="value"
                          nameKey="name"
                          cx="50%"
                          cy="50%"
                          innerRadius={56}
                          outerRadius={86}
                          paddingAngle={3}
                        >
                          {lifecyclePieData.map((entry) => (
                            <Cell key={entry.name} fill={entry.color} />
                          ))}
                        </Pie>
                        <Tooltip
                          formatter={(value, name) => {
                            const num = Number(value || 0);
                            const total = report.kpis.totalBeneficiaries || 1;
                            const pct = Math.round((num / total) * 1000) / 10;
                            return [`${num} (${pct}%)`, String(name)];
                          }}
                          contentStyle={{
                            borderRadius: '10px',
                            borderColor: '#CBD5E1',
                            fontSize: '12px',
                          }}
                        />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>

                  <div className="w-full sm:w-1/2 lg:w-full xl:w-1/2 space-y-2">
                    {lifecyclePieData.map((item) => (
                      <div
                        key={item.name}
                        className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-slate-50 border border-slate-100 text-xs"
                      >
                        <span className="flex items-center gap-2 font-medium text-slate-700">
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: item.color }}
                          />
                          {item.name}
                        </span>
                        <span className="font-mono font-bold text-[#0D2448] tabular-nums">
                          {item.value}{' '}
                          <span className="text-slate-400 font-normal">
                            ({item.pct}%)
                          </span>
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* B. State-Wise Beneficiary Distribution */}
            <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 shadow-xs">
              <div className="flex items-start justify-between gap-3 mb-4">
                <div>
                  <h3 className="font-display text-base font-bold text-[#0D2448]">
                    State-Wise Beneficiary Distribution
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Comparison of total unique beneficiaries registered across Indian states
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setStateSortDesc((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-[11px] font-semibold text-[#184078] cursor-pointer shrink-0"
                >
                  <ArrowDownUp className="w-3.5 h-3.5" />
                  {stateSortDesc ? 'Highest First' : 'Lowest First'}
                </button>
              </div>

              {sortedStateData.length === 0 ? (
                <EmptyChartState message="No state-level beneficiary records available for the current filters." />
              ) : (
                <div className="h-[260px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={sortedStateData}
                      layout="vertical"
                      margin={{ top: 4, right: 24, left: 16, bottom: 4 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false} />
                      <XAxis
                        type="number"
                        allowDecimals={false}
                        tick={{ fontSize: 11, fill: '#64748B' }}
                      />
                      <YAxis
                        type="category"
                        dataKey="state"
                        width={120}
                        tick={{ fontSize: 11, fill: '#1E293B', fontWeight: 500 }}
                      />
                      <Tooltip
                        contentStyle={{
                          borderRadius: '10px',
                          borderColor: '#CBD5E1',
                          fontSize: '12px',
                        }}
                      />
                      <Bar
                        dataKey="total"
                        name="Total Beneficiaries"
                        fill="#184078"
                        radius={[0, 6, 6, 0]}
                        barSize={20}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>
          </div>

          {/* Analytics Graphs Grid: Row 2 (Monthly Registration Trends + Program Distribution + Placement Analytics) */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* C. Monthly Registration Trends */}
            <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs">
              <div className="flex items-start justify-between gap-2 mb-4">
                <div>
                  <h3 className="font-display text-base font-bold text-[#0D2448]">
                    Monthly Registration Trends
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Unique beneficiaries registered per month
                    {(dateFrom || dateTo) &&
                      ` (${dateFrom || 'Start'} to ${dateTo || 'Present'})`}
                  </p>
                </div>
                <span className="text-[11px] font-mono font-semibold text-[#184078] bg-[#EEF4FA] px-2 py-0.5 rounded">
                  {report.kpis.totalBeneficiaries} total
                </span>
              </div>

              {registrationChartData.length === 0 ? (
                <EmptyChartState message="No monthly registration data found in the selected date range." />
              ) : (
                <div className="h-[260px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart
                      data={registrationChartData}
                      margin={{ top: 8, right: 16, left: 0, bottom: 4 }}
                    >
                      <defs>
                        <linearGradient id="regFill" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#10B0E0" stopOpacity={0.35} />
                          <stop offset="95%" stopColor="#10B0E0" stopOpacity={0.02} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                      <XAxis
                        dataKey="label"
                        tick={{ fontSize: 11, fill: '#64748B' }}
                      />
                      <YAxis
                        allowDecimals={false}
                        tick={{ fontSize: 11, fill: '#64748B' }}
                      />
                      <Tooltip
                        contentStyle={{
                          borderRadius: '10px',
                          borderColor: '#CBD5E1',
                          fontSize: '12px',
                        }}
                      />
                      <Area
                        type="monotone"
                        dataKey="registrations"
                        name="Registrations"
                        stroke="#184078"
                        strokeWidth={2.5}
                        fillOpacity={1}
                        fill="url(#regFill)"
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>

            {/* D. Program-Wise Beneficiary Distribution */}
            <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs">
              <div className="mb-4">
                <h3 className="font-display text-base font-bold text-[#0D2448]">
                  Program-Wise Beneficiary Distribution
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Comparing unique beneficiaries vs enrollment records across interventions
                </p>
              </div>

              {programChartData.every((p) => p.totalEnrollments === 0) ? (
                <EmptyChartState message="No program enrollment records match the active filters." />
              ) : (
                <div className="h-[260px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={programChartData}
                      margin={{ top: 8, right: 12, left: 0, bottom: 10 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                      <XAxis
                        dataKey="name"
                        tick={{ fontSize: 10, fill: '#475569' }}
                        interval={0}
                      />
                      <YAxis
                        allowDecimals={false}
                        tick={{ fontSize: 11, fill: '#64748B' }}
                      />
                      <Tooltip
                        contentStyle={{
                          borderRadius: '10px',
                          borderColor: '#CBD5E1',
                          fontSize: '12px',
                        }}
                      />
                      <Legend wrapperStyle={{ fontSize: '11px' }} />
                      <Bar
                        dataKey="uniqueBeneficiaries"
                        name="Unique Beneficiaries"
                        fill="#184078"
                        radius={[4, 4, 0, 0]}
                      />
                      <Bar
                        dataKey="totalEnrollments"
                        name="Program Enrollments"
                        fill="#10B0E0"
                        radius={[4, 4, 0, 0]}
                      />
                      <Bar
                        dataKey="placed"
                        name="Placed Outcomes"
                        fill="#48A048"
                        radius={[4, 4, 0, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>
          </div>

          {/* E. Placement Analytics */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs">
            <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 pb-4 mb-4 border-b border-slate-100">
              <div>
                <h3 className="font-display text-base font-bold text-[#0D2448]">
                  Placement Analytics &amp; Outcomes Over Time
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Tracks verified employment outcomes across Impact Hiring &amp; career transitions
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <div className="px-3 py-2 rounded-lg bg-[#E8F6E8] border border-[#BFE2BF]">
                  <p className="text-[10px] uppercase font-bold text-[#2D6E2D]">
                    Placed Beneficiaries
                  </p>
                  <p className="font-mono text-lg font-bold text-[#3B873B]">
                    {report.kpis.placedBeneficiaries}
                  </p>
                </div>
                <div className="px-3 py-2 rounded-lg bg-slate-50 border border-slate-200">
                  <p className="text-[10px] uppercase font-bold text-slate-500">
                    Placement Rate
                  </p>
                  <p className="font-mono text-lg font-bold text-[#0D2448]">
                    {placementRatePct}%
                  </p>
                </div>
                <div className="px-3 py-2 rounded-lg bg-[#EEF4FA] border border-[#C6D6EC]">
                  <p className="text-[10px] uppercase font-bold text-[#184078]">
                    Placement Enrollments
                  </p>
                  <p className="font-mono text-lg font-bold text-[#184078]">
                    {report.kpis.totalPlacementEnrollments}
                  </p>
                </div>
              </div>
            </div>

            {placementChartData.length === 0 ? (
              <EmptyChartState message="No placement outcomes recorded within the selected filter scope yet." />
            ) : (
              <div className="h-[240px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={placementChartData}
                    margin={{ top: 8, right: 16, left: 0, bottom: 4 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                    <XAxis
                      dataKey="label"
                      tick={{ fontSize: 11, fill: '#64748B' }}
                    />
                    <YAxis
                      allowDecimals={false}
                      tick={{ fontSize: 11, fill: '#64748B' }}
                    />
                    <Tooltip
                      contentStyle={{
                        borderRadius: '10px',
                        borderColor: '#CBD5E1',
                        fontSize: '12px',
                      }}
                    />
                    <Bar
                      dataKey="placements"
                      name="Placements"
                      fill="#48A048"
                      radius={[6, 6, 0, 0]}
                      barSize={36}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>

          {/* Program Performance Matrix (Tabular Reconciliation) */}
          <div className="bg-white/95 border border-[#D0DCEB] rounded-xl overflow-hidden shadow-xs">
            <div className="px-6 py-4 border-b border-slate-200">
              <h2 className="font-display text-base font-semibold text-slate-900">
                Program Intervention Breakdown
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Live PostgreSQL aggregation distinguishing unique beneficiaries from multi-stage enrollments
              </p>
            </div>
            <div className="md:hidden divide-y divide-[#E2EAF4]">
              {report.programBreakdown.map((row) => (
                <div key={row.programId} className="p-4 space-y-2 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-900">
                      0{row.stageOrder}. {row.name}
                    </span>
                    <span className="text-slate-500">{row.category}</span>
                  </div>
                  <div className="grid grid-cols-3 gap-2 font-mono tabular-nums text-[11px] bg-[#F4F8FC] rounded-lg p-2.5">
                    <div>
                      <p className="text-slate-500 font-sans">Unique / Enr.</p>
                      <p className="font-semibold text-slate-900">
                        {row.uniqueBeneficiaries} / {row.totalEnrollments}
                      </p>
                    </div>
                    <div>
                      <p className="text-slate-500 font-sans">Active / Done</p>
                      <p className="font-semibold text-slate-800">
                        {row.active} / {row.completed}
                      </p>
                    </div>
                    <div>
                      <p className="text-slate-500 font-sans">Placed / Avg</p>
                      <p className="font-semibold text-[#3B873B]">
                        {row.placed} ({row.avgScore > 0 ? `${row.avgScore}%` : '—'})
                      </p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-medium text-slate-500 bg-slate-50/70">
                    <th className="py-3 px-4">Program</th>
                    <th className="py-3 px-4">Category</th>
                    <th className="py-3 px-4 text-right">Unique Beneficiaries</th>
                    <th className="py-3 px-4 text-right">Total Enrollments</th>
                    <th className="py-3 px-4 text-right">Active</th>
                    <th className="py-3 px-4 text-right">Completed / Exited</th>
                    <th className="py-3 px-4 text-right">Placed</th>
                    <th className="py-3 px-4 text-right">Avg Assessment</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-xs">
                  {report.programBreakdown.map((row) => (
                    <tr key={row.programId} className="hover:bg-slate-50">
                      <td className="py-2.5 px-4 font-medium text-slate-900">
                        0{row.stageOrder}. {row.name}
                      </td>
                      <td className="py-2.5 px-4 text-slate-600">
                        {row.category}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold text-[#184078]">
                        {row.uniqueBeneficiaries}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-900">
                        {row.totalEnrollments}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-700">
                        {row.active}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-700">
                        {row.completed}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-[#3B873B] font-medium">
                        {row.placed}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-700">
                        {row.avgScore > 0 ? `${row.avgScore}%` : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* District Impact Matrix */}
          <div className="bg-white/95 border border-[#D0DCEB] rounded-xl overflow-hidden shadow-xs">
            <div className="px-6 py-4 border-b border-[#D0DCEB] bg-[#F4F8FC]">
              <h2 className="font-display text-base font-semibold text-[#184078]">
                District-Wise Reach &amp; Outcomes
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Reconciles directly with total registered beneficiaries in scope ({report.kpis.totalBeneficiaries})
              </p>
            </div>
            {report.districtBreakdown.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                No district breakdown rows match the active filters.
              </div>
            ) : (
              <>
                <div className="md:hidden divide-y divide-[#E2EAF4]">
                  {report.districtBreakdown.map((d) => (
                    <div key={`${d.state}-${d.district}`} className="p-4 space-y-2 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-slate-900">
                          {d.district}, {d.state}
                        </span>
                        <span className="font-mono font-semibold text-[#184078] tabular-nums">
                          {d.total} total
                        </span>
                      </div>
                      <div className="grid grid-cols-4 gap-2 font-mono tabular-nums text-[11px] bg-[#F4F8FC] rounded-lg p-2.5">
                        <div>
                          <p className="text-slate-500 font-sans">Active</p>
                          <p className="font-semibold text-slate-800">{d.active}</p>
                        </div>
                        <div>
                          <p className="text-slate-500 font-sans">Ready</p>
                          <p className="font-semibold text-[#B37A00]">{d.transitionReady}</p>
                        </div>
                        <div>
                          <p className="text-slate-500 font-sans">Placed</p>
                          <p className="font-semibold text-[#3B873B]">{d.placed}</p>
                        </div>
                        <div>
                          <p className="text-slate-500 font-sans">Follow-up</p>
                          <p className="font-semibold text-[#C81E25]">{d.needsFollowUp}</p>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-[#D0DCEB] text-xs font-medium text-[#2F496B] bg-[#EDF3FA]">
                        <th className="py-3 px-4">District</th>
                        <th className="py-3 px-4">State</th>
                        <th className="py-3 px-4 text-right">Total</th>
                        <th className="py-3 px-4 text-right">Active</th>
                        <th className="py-3 px-4 text-right">Transition Ready</th>
                        <th className="py-3 px-4 text-right">Placed</th>
                        <th className="py-3 px-4 text-right">Needs Follow-up</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 text-xs">
                      {report.districtBreakdown.map((d) => (
                        <tr key={`${d.state}-${d.district}`} className="hover:bg-slate-50">
                          <td className="py-2.5 px-4 font-medium text-slate-900">
                            {d.district}
                          </td>
                          <td className="py-2.5 px-4 text-slate-600">{d.state}</td>
                          <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-900">
                            {d.total}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-700">
                            {d.active}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono tabular-nums text-[#B37A00] font-medium">
                            {d.transitionReady}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono tabular-nums text-[#3B873B] font-medium">
                            {d.placed}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono tabular-nums text-[#C81E25]">
                            {d.needsFollowUp}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        </>
      ) : null}
    </div>
  );
}
