import { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeftRight,
  BarChart3,
  ClipboardList,
  GraduationCap,
  Layers,
  LayoutDashboard,
  LogOut,
  Plus,
  Shield,
  Users,
} from 'lucide-react';
import { AuthProvider, useAuth } from './contexts/AuthContext.tsx';
import { apiFetch } from './lib/api.ts';
import type {
  AppRole,
  BeneficiarySummary,
  PaginatedResponse,
  Program,
  RegistrySummary,
  ReportingSummary,
  TransitionQueueResponse,
  TransitionRecommendation,
} from './types.ts';
import { SignInView } from './components/SignInView.tsx';
import { OverviewView } from './components/OverviewView.tsx';
import { BeneficiariesView } from './components/BeneficiariesView.tsx';
import { TransitionsView } from './components/TransitionsView.tsx';
import { ReportsView } from './components/ReportsView.tsx';
import { ProgramsView } from './components/ProgramsView.tsx';
import { RegisterBeneficiaryModal } from './components/RegisterBeneficiaryModal.tsx';
import { BeneficiaryDossierModal } from './components/BeneficiaryDossierModal.tsx';
import { RegistryDashboardView } from './components/RegistryDashboardView.tsx';
import { BeneficiaryDashboardView } from './components/BeneficiaryDashboardView.tsx';
import { UserManagementView } from './components/UserManagementView.tsx';
import { AccessDeniedView } from './components/AccessDeniedView.tsx';
import { OfflineIndicator } from './components/OfflineIndicator.tsx';

type NavTab =
  | 'overview'
  | 'registry'
  | 'beneficiaries'
  | 'transitions'
  | 'reports'
  | 'programs'
  | 'users'
  | 'my-journey';

const TAB_TITLES: Record<NavTab, string> = {
  overview: 'Lifecycle Overview',
  registry: 'Registry Dashboard',
  beneficiaries: 'Beneficiary Registry',
  transitions: 'Transition Queue',
  reports: 'Custom Reports',
  programs: 'Programs & Transition Rules',
  users: 'User Roles & Access Control',
  'my-journey': 'My Learning Journey',
};

const PATH_TO_TAB: Record<string, NavTab> = {
  '/overview': 'overview',
  '/registry': 'registry',
  '/beneficiaries': 'beneficiaries',
  '/transitions': 'transitions',
  '/reports': 'reports',
  '/programs': 'programs',
  '/users': 'users',
  '/my-journey': 'my-journey',
};

const TAB_TO_PATH: Record<NavTab, string> = {
  overview: '/overview',
  registry: '/registry',
  beneficiaries: '/beneficiaries',
  transitions: '/transitions',
  reports: '/reports',
  programs: '/programs',
  users: '/users',
  'my-journey': '/my-journey',
};

const ALLOWED_TABS_BY_ROLE: Record<AppRole, NavTab[]> = {
  ADMIN: [
    'overview',
    'registry',
    'beneficiaries',
    'transitions',
    'reports',
    'programs',
    'users',
  ],
  REGISTRY: ['registry', 'beneficiaries', 'transitions', 'programs'],
  BENEFICIARY: ['my-journey'],
};

const DEFAULT_TAB_BY_ROLE: Record<AppRole, NavTab> = {
  ADMIN: 'overview',
  REGISTRY: 'registry',
  BENEFICIARY: 'my-journey',
};

const PAGE_SIZE = 50;

function resolveRouteForRole(pathname: string, role: AppRole): {
  tab: NavTab | null;
  unauthorized: boolean;
} {
  const clean = pathname.replace(/\/+$/, '') || '/';
  if (clean === '/') {
    return { tab: DEFAULT_TAB_BY_ROLE[role], unauthorized: false };
  }
  const matched = PATH_TO_TAB[clean];
  if (!matched) {
    return { tab: null, unauthorized: true };
  }
  if (!ALLOWED_TABS_BY_ROLE[role].includes(matched)) {
    return { tab: null, unauthorized: true };
  }
  return { tab: matched, unauthorized: false };
}

function Workspace() {
  const {
    user,
    profile,
    role,
    loading: authLoading,
    signOut,
    refreshProfile,
  } = useAuth();

  const [currentPath, setCurrentPath] = useState<string>(() =>
    typeof window !== 'undefined' ? window.location.pathname : '/'
  );

  useEffect(() => {
    const onPopState = () => {
      setCurrentPath(window.location.pathname);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigateTo = useCallback(
    (tab: NavTab) => {
      const targetPath =
        role && tab === DEFAULT_TAB_BY_ROLE[role] ? '/' : TAB_TO_PATH[tab];
      if (window.location.pathname !== targetPath) {
        window.history.pushState({}, '', targetPath);
      }
      setCurrentPath(targetPath);
    },
    [role]
  );

  const navigateHome = useCallback(() => {
    if (window.location.pathname !== '/') {
      window.history.pushState({}, '', '/');
    }
    setCurrentPath('/');
  }, []);

  const [programs, setPrograms] = useState<Program[]>([]);
  const [beneficiaries, setBeneficiaries] = useState<BeneficiarySummary[]>([]);
  const [beneficiaryTotal, setBeneficiaryTotal] = useState(0);
  const [beneficiaryPage, setBeneficiaryPage] = useState(1);
  const [beneficiaryTotalPages, setBeneficiaryTotalPages] = useState(1);

  const [transitions, setTransitions] = useState<TransitionRecommendation[]>(
    []
  );
  const [transitionTotal, setTransitionTotal] = useState(0);
  const [transitionPage, setTransitionPage] = useState(1);
  const [transitionTotalPages, setTransitionTotalPages] = useState(1);
  const [transitionStatusFilter, setTransitionStatusFilter] =
    useState('Pending Review');
  const [pendingCount, setPendingCount] = useState(0);

  const [report, setReport] = useState<ReportingSummary | null>(null);
  const [registrySummary, setRegistrySummary] = useState<RegistrySummary | null>(
    null
  );
  const [loadingData, setLoadingData] = useState(false);
  const [dataError, setDataError] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [stageFilter, setStageFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');
  const [districtFilter, setDistrictFilter] = useState('All');

  const [showRegister, setShowRegister] = useState(false);
  const [selectedBeneficiaryId, setSelectedBeneficiaryId] = useState<
    number | null
  >(null);

  const [avatarErr, setAvatarErr] = useState(false);

  // Debounce live search input so typing doesn't spam queries
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search);
      setBeneficiaryPage(1);
    }, 250);
    return () => clearTimeout(timer);
  }, [search]);

  const fetchAllData = useCallback(async () => {
    if (!user || !role || role === 'BENEFICIARY') return;
    setLoadingData(true);
    setDataError(null);
    try {
      const benParams = new URLSearchParams();
      if (debouncedSearch.trim()) benParams.set('search', debouncedSearch.trim());
      if (stageFilter !== 'All') benParams.set('stage', stageFilter);
      if (statusFilter !== 'All') benParams.set('status', statusFilter);
      if (districtFilter !== 'All') benParams.set('district', districtFilter);
      benParams.set('page', String(beneficiaryPage));
      benParams.set('pageSize', String(PAGE_SIZE));

      const transParams = new URLSearchParams();
      if (transitionStatusFilter !== 'All') {
        transParams.set('status', transitionStatusFilter);
      }
      transParams.set('page', String(transitionPage));
      transParams.set('pageSize', String(PAGE_SIZE));

      if (role === 'ADMIN') {
        const [progData, benData, transData, repData, regData] =
          await Promise.all([
            apiFetch<Program[]>('/api/programs'),
            apiFetch<PaginatedResponse<BeneficiarySummary>>(
              `/api/beneficiaries?${benParams.toString()}`
            ),
            apiFetch<TransitionQueueResponse>(
              `/api/transitions?${transParams.toString()}`
            ),
            apiFetch<ReportingSummary>('/api/reports/summary'),
            apiFetch<RegistrySummary>('/api/registry/summary'),
          ]);

        setPrograms(progData);
        setBeneficiaries(benData.items);
        setBeneficiaryTotal(benData.total);
        setBeneficiaryTotalPages(benData.totalPages);

        setTransitions(transData.items);
        setTransitionTotal(transData.total);
        setTransitionTotalPages(transData.totalPages);
        setPendingCount(transData.pendingCount);

        setReport(repData);
        setRegistrySummary(regData);
      } else {
        const [progData, benData, transData, regData] = await Promise.all([
          apiFetch<Program[]>('/api/programs'),
          apiFetch<PaginatedResponse<BeneficiarySummary>>(
            `/api/beneficiaries?${benParams.toString()}`
          ),
          apiFetch<TransitionQueueResponse>(
            `/api/transitions?${transParams.toString()}`
          ),
          apiFetch<RegistrySummary>('/api/registry/summary'),
        ]);

        setPrograms(progData);
        setBeneficiaries(benData.items);
        setBeneficiaryTotal(benData.total);
        setBeneficiaryTotalPages(benData.totalPages);

        setTransitions(transData.items);
        setTransitionTotal(transData.total);
        setTransitionTotalPages(transData.totalPages);
        setPendingCount(transData.pendingCount);

        setReport(null);
        setRegistrySummary(regData);
      }
    } catch (err: unknown) {
      setDataError(
        err instanceof Error ? err.message : 'Failed to load platform data.'
      );
    } finally {
      setLoadingData(false);
    }
  }, [
    user,
    role,
    debouncedSearch,
    stageFilter,
    statusFilter,
    districtFilter,
    beneficiaryPage,
    transitionStatusFilter,
    transitionPage,
  ]);

  useEffect(() => {
    if (user && role && role !== 'BENEFICIARY') {
      fetchAllData();
    }
  }, [user, role, fetchAllData]);

  if (authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-sm text-[#184078] font-medium">
          Loading Nirmaan One...
        </div>
      </div>
    );
  }

  if (!user || !profile || !role) {
    return (
      <>
        <SignInView />
        <OfflineIndicator />
      </>
    );
  }

  const routeState = resolveRouteForRole(currentPath, role);
  const activeTab = routeState.tab;
  const isAdmin = role === 'ADMIN';
  const canRegister = role === 'ADMIN' || role === 'REGISTRY';
  const readOnly = !isAdmin;

  const allNavItems: Array<{
    id: NavTab;
    label: string;
    shortLabel: string;
    icon: typeof LayoutDashboard;
    count?: number;
    roles: AppRole[];
  }> = [
    {
      id: 'overview',
      label: 'Home',
      shortLabel: 'Home',
      icon: LayoutDashboard,
      roles: ['ADMIN'],
    },
    {
      id: 'registry',
      label: 'Registry',
      shortLabel: 'Registry',
      icon: ClipboardList,
      roles: ['REGISTRY'],
    },
    {
      id: 'beneficiaries',
      label: 'Kids & Youth',
      shortLabel: 'Kids',
      icon: Users,
      roles: ['ADMIN', 'REGISTRY'],
    },
    {
      id: 'transitions',
      label: 'Next Stage',
      shortLabel: 'Next',
      icon: ArrowLeftRight,
      count: pendingCount > 0 ? pendingCount : undefined,
      roles: ['ADMIN', 'REGISTRY'],
    },
    {
      id: 'reports',
      label: 'Reports',
      shortLabel: 'Reports',
      icon: BarChart3,
      roles: ['ADMIN'],
    },
    {
      id: 'programs',
      label: 'Programs',
      shortLabel: 'Programs',
      icon: Layers,
      roles: ['ADMIN', 'REGISTRY'],
    },
    {
      id: 'users',
      label: 'Users',
      shortLabel: 'Users',
      icon: Shield,
      roles: ['ADMIN'],
    },
    {
      id: 'my-journey',
      label: 'My Journey',
      shortLabel: 'Journey',
      icon: GraduationCap,
      roles: ['BENEFICIARY'],
    },
  ];

  const navItems = allNavItems.filter((item) => item.roles.includes(role));

  const coordinatorAvatar =
    !avatarErr && user.photoURL
      ? user.photoURL
      : '/src/assets/images/avatar_program_lead_1796641800294.jpg';

  const pageTitle = activeTab ? TAB_TITLES[activeTab] : 'Access Denied';

  return (
    <div className="min-h-screen flex flex-col overflow-x-hidden">
      {/* Top Navigation Bar (Desktop & Mobile) */}
      <header className="bg-[#184078] text-white border-b border-[#102B52] sticky top-0 z-40 no-print">
        <div className="max-w-[1440px] mx-auto px-3 sm:px-5 h-14 flex items-center justify-between gap-2 sm:gap-3 lg:gap-4">
          <button
            type="button"
            onClick={navigateHome}
            className="flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <img
              src="/assets/aistudio/image.png"
              alt="Nirmaan.org"
              className="h-7 sm:h-8 w-auto rounded-md bg-white px-1.5 py-0.5 shrink-0 object-contain"
            />
            <span className="font-display text-sm sm:text-base xl:text-lg font-bold tracking-tight text-white">
              Nirmaan <span className="text-[#10B0E0]">One</span>
            </span>
          </button>

          <nav
            className="hidden lg:flex flex-1 items-stretch h-full min-w-0 overflow-x-auto no-scrollbar"
            aria-label="Primary navigation"
          >
            <div className="flex items-stretch h-full gap-0.5 2xl:gap-1 mx-auto">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => navigateTo(item.id)}
                    className={`inline-flex items-center gap-1.5 px-2 xl:px-2.5 2xl:px-3.5 text-xs xl:text-[13px] 2xl:text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer border-t-2 ${
                      active
                        ? 'border-[#F8B810] text-[#FFE082] bg-[#102B52]/70'
                        : 'border-transparent text-sky-100/85 hover:text-white hover:bg-[#1E4E8E]/50'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 2xl:w-4 2xl:h-4 shrink-0" aria-hidden="true" />
                    <span>{item.label}</span>
                    {item.count !== undefined && (
                      <span className="font-mono text-[11px] 2xl:text-xs tabular-nums text-[#F8B810] font-semibold">
                        ({item.count})
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            {canRegister && (
              <button
                type="button"
                onClick={() => setShowRegister(true)}
                className="inline-flex items-center gap-1.5 px-2.5 xl:px-3 py-1.5 min-h-[34px] text-xs font-semibold text-[#184078] bg-[#F8B810] hover:bg-[#FBC93D] rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span className="hidden xl:inline">Register Beneficiary</span>
                <span className="xl:hidden">Register</span>
              </button>
            )}

            <div className="hidden md:flex items-center gap-2 pl-2 border-l border-[#2B5999]/70 shrink-0">
              <span className="px-2 py-0.5 text-[10px] font-mono font-semibold tracking-wide bg-[#102B52] text-[#7DD3FC] border border-[#2B5999] rounded">
                {role}
              </span>
              <img
                src={coordinatorAvatar}
                alt={profile.name || 'User'}
                referrerPolicy="no-referrer"
                onError={() => setAvatarErr(true)}
                className="w-7 h-7 rounded-md object-cover border border-[#2B5999] shrink-0"
              />
              <button
                type="button"
                onClick={signOut}
                title={`Sign out (${profile.email})`}
                aria-label="Sign out"
                className="p-1.5 text-sky-200 hover:text-white hover:bg-[#1E4E8E]/60 rounded-md transition-colors cursor-pointer"
              >
                <LogOut className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>

        {/* Mobile & Tablet Top Navigation Strip */}
        <nav
          aria-label="Mobile navigation"
          className="lg:hidden border-t border-[#2B5999]/60 bg-[#143566] flex overflow-x-auto no-scrollbar"
        >
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigateTo(item.id)}
                className={`flex-1 min-w-[72px] flex flex-col items-center justify-center gap-0.5 py-2 min-h-[44px] text-[11px] font-medium transition-colors border-t-2 cursor-pointer ${
                  active
                    ? 'border-[#F8B810] text-[#FFE082] bg-[#102B52]/70'
                    : 'border-transparent text-sky-100/80 hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span className="truncate max-w-full px-1">
                  {item.shortLabel}
                </span>
              </button>
            );
          })}
        </nav>
      </header>

      <main className="flex-1 p-3 sm:p-6 max-w-[1440px] w-full mx-auto">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-5 no-print">
          <div className="flex items-center gap-2 text-sm">
            <span className="text-[#4C6484]">Nirmaan One</span>
            <span className="text-[#BACADE]" aria-hidden="true">
              /
            </span>
            <h1 className="font-display text-lg font-bold text-[#184078]">
              {pageTitle}
            </h1>
          </div>

          <div className="flex md:hidden items-center gap-2">
            <span className="px-2 py-0.5 text-[10px] font-mono font-semibold bg-[#E6EEF8] text-[#184078] rounded">
              {role}
            </span>
            <button
              type="button"
              onClick={signOut}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#184078] bg-white border border-[#D0DCEB] rounded-lg"
            >
              <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Sign out</span>
            </button>
          </div>
        </div>

        {dataError && (
          <div className="mb-6 text-sm text-red-700 bg-red-50 border border-red-200 rounded-xl px-4 py-3 flex items-center justify-between gap-4">
            <span>{dataError}</span>
            <button
              type="button"
              onClick={fetchAllData}
              className="text-xs font-medium underline cursor-pointer shrink-0"
            >
              Retry
            </button>
          </div>
        )}

        {routeState.unauthorized || !activeTab ? (
          <AccessDeniedView
            role={role}
            attemptedPath={currentPath}
            onGoHome={navigateHome}
          />
        ) : (
          <>
            {activeTab === 'overview' && isAdmin && (
              <OverviewView
                report={report}
                transitions={transitions}
                beneficiaries={beneficiaries}
                loading={loadingData}
                onSelectBeneficiary={(id) => setSelectedBeneficiaryId(id)}
                onNavigate={(tab) => navigateTo(tab)}
              />
            )}

            {activeTab === 'registry' && (role === 'ADMIN' || role === 'REGISTRY') && (
              <RegistryDashboardView
                summary={registrySummary}
                beneficiaries={beneficiaries}
                total={beneficiaryTotal}
                page={beneficiaryPage}
                pageSize={PAGE_SIZE}
                totalPages={beneficiaryTotalPages}
                programs={programs}
                transitions={transitions}
                search={search}
                stageFilter={stageFilter}
                statusFilter={statusFilter}
                districtFilter={districtFilter}
                loading={loadingData}
                onSearchChange={setSearch}
                onStageFilterChange={(val) => {
                  setStageFilter(val);
                  setBeneficiaryPage(1);
                }}
                onStatusFilterChange={(val) => {
                  setStatusFilter(val);
                  setBeneficiaryPage(1);
                }}
                onDistrictFilterChange={(val) => {
                  setDistrictFilter(val);
                  setBeneficiaryPage(1);
                }}
                onPageChange={setBeneficiaryPage}
                onSelectBeneficiary={(id) => setSelectedBeneficiaryId(id)}
                onNavigateTransitions={() => navigateTo('transitions')}
                onOpenRegister={() => setShowRegister(true)}
              />
            )}

            {activeTab === 'beneficiaries' &&
              (role === 'ADMIN' || role === 'REGISTRY') && (
                <BeneficiariesView
                  beneficiaries={beneficiaries}
                  total={beneficiaryTotal}
                  page={beneficiaryPage}
                  pageSize={PAGE_SIZE}
                  totalPages={beneficiaryTotalPages}
                  programs={programs}
                  districts={
                    report?.districts || registrySummary?.districts || []
                  }
                  search={search}
                  stageFilter={stageFilter}
                  statusFilter={statusFilter}
                  districtFilter={districtFilter}
                  loading={loadingData}
                  onSearchChange={setSearch}
                  onStageFilterChange={(val) => {
                    setStageFilter(val);
                    setBeneficiaryPage(1);
                  }}
                  onStatusFilterChange={(val) => {
                    setStatusFilter(val);
                    setBeneficiaryPage(1);
                  }}
                  onDistrictFilterChange={(val) => {
                    setDistrictFilter(val);
                    setBeneficiaryPage(1);
                  }}
                  onPageChange={setBeneficiaryPage}
                  onSelectBeneficiary={(id) => setSelectedBeneficiaryId(id)}
                  onOpenRegister={() => setShowRegister(true)}
                  readOnly={readOnly}
                  canRegister={canRegister}
                />
              )}

            {activeTab === 'transitions' &&
              (role === 'ADMIN' || role === 'REGISTRY') && (
                <TransitionsView
                  transitions={transitions}
                  total={transitionTotal}
                  page={transitionPage}
                  pageSize={PAGE_SIZE}
                  totalPages={transitionTotalPages}
                  statusFilter={transitionStatusFilter}
                  loading={loadingData}
                  onStatusFilterChange={(st) => {
                    setTransitionStatusFilter(st);
                    setTransitionPage(1);
                  }}
                  onPageChange={setTransitionPage}
                  onRefresh={fetchAllData}
                  onSelectBeneficiary={(id) => setSelectedBeneficiaryId(id)}
                  readOnly={readOnly}
                />
              )}

            {activeTab === 'reports' && isAdmin && (
              <ReportsView
                programs={programs}
                onNavigateToBeneficiaries={(filters) => {
                  setSearch('');
                  setStageFilter(filters.stage || 'All');
                  setStatusFilter(filters.status || 'All');
                  setDistrictFilter(filters.district || 'All');
                  setBeneficiaryPage(1);
                  navigateTo('beneficiaries');
                }}
              />
            )}

            {activeTab === 'programs' &&
              (role === 'ADMIN' || role === 'REGISTRY') && (
                <ProgramsView programs={programs} />
              )}

            {activeTab === 'users' && isAdmin && (
              <UserManagementView
                currentUserUid={profile.uid}
                onRefreshGlobal={async () => {
                  await refreshProfile();
                  await fetchAllData();
                }}
              />
            )}

            {activeTab === 'my-journey' && role === 'BENEFICIARY' && (
              <BeneficiaryDashboardView
                userEmail={profile.email}
                userUid={profile.uid}
              />
            )}
          </>
        )}
      </main>

      {canRegister && showRegister && (
        <RegisterBeneficiaryModal
          programs={programs}
          onClose={() => setShowRegister(false)}
          onCreated={fetchAllData}
          onSelectExistingBeneficiary={(beneficiaryId) => {
            setShowRegister(false);
            setSelectedBeneficiaryId(beneficiaryId);
          }}
          requiresApproval={role === 'REGISTRY'}
        />
      )}

      {selectedBeneficiaryId !== null &&
        (role === 'ADMIN' || role === 'REGISTRY') && (
          <BeneficiaryDossierModal
            beneficiaryId={selectedBeneficiaryId}
            programs={programs}
            onClose={() => setSelectedBeneficiaryId(null)}
            onUpdated={fetchAllData}
            readOnly={readOnly}
          />
        )}

      <OfflineIndicator />
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <Workspace />
    </AuthProvider>
  );
}
