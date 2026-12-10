export type AppRole = 'ADMIN' | 'REGISTRY' | 'BENEFICIARY';
export type AccountStatus = 'Active' | 'Suspended';

export interface UserProfile {
  uid: string;
  email: string;
  name: string;
  role: AppRole;
  accountStatus: AccountStatus;
  beneficiaryId: number | null;
  linkedBeneficiary: {
    id: number;
    nirmaanId: string;
    fullName: string;
    currentStage: string;
    status: string;
  } | null;
}

export interface Program {
  id: number;
  code: string;
  name: string;
  stageOrder: number;
  category: string;
  minAge: number;
  maxAge: number;
  description: string;
  nextProgramCode: string | null;
  eligibilityCriteria: string;
}

export interface EnrollmentRecord {
  id: number;
  beneficiaryId: number;
  programId: number;
  programCode: string;
  programName: string;
  stageOrder: number;
  category?: string;
  cohort: string;
  centerName: string;
  enrolledDate: string;
  exitDate: string | null;
  enrollmentStatus: string;
  attendancePct: number | null;
  assessmentScore: number | null;
  outcomeSummary: string | null;
}

export interface LifecycleEvent {
  id: number;
  beneficiaryId: number;
  programId: number | null;
  programName: string | null;
  eventType: string;
  title: string;
  notes: string | null;
  eventDate: string;
  recordedBy: string;
}

export interface TransitionRecommendation {
  id: number;
  beneficiaryId: number;
  nirmaanId?: string;
  fullName?: string;
  district?: string;
  state?: string;
  educationLevel?: string;
  age?: number;
  fromProgramId: number;
  toProgramId: number;
  fromProgramName: string;
  toProgramName: string;
  toProgramCode: string;
  eligibilityReason: string;
  priority: string;
  status: string;
  notes: string | null;
  createdAt?: string;
}

export interface BeneficiarySummary {
  id: number;
  nirmaanId: string;
  fullName: string;
  dateOfBirth: string;
  age: number;
  gender: string;
  guardianName: string | null;
  phone: string | null;
  email?: string | null;
  district: string;
  state: string;
  educationLevel: string;
  householdIncomeBand: string;
  donorName?: string | null;
  govtIdType?: string | null;
  govtIdNumber?: string | null;
  govtIdProofName?: string | null;
  govtIdProofMime?: string | null;
  currentStage: string;
  status: string;
  registrationStatus?: string;
  firebaseUid?: string | null;
  enrollments: EnrollmentRecord[];
  pendingTransitionCount: number;
}

export interface BeneficiaryDetail extends BeneficiarySummary {
  govtIdProofData?: string | null;
  events: LifecycleEvent[];
  transitions: TransitionRecommendation[];
}

export interface ReportingSummary {
  kpis: {
    totalBeneficiaries: number;
    activeBeneficiaries: number;
    multiProgramBeneficiaries: number;
    transitionReady: number;
    placedBeneficiaries: number;
    needsFollowUpBeneficiaries: number;
    pendingReviews: number;
    completedTransitions: number;
    unmappedGeographyCount: number;
    totalPlacementEnrollments: number;
  };
  programBreakdown: Array<{
    programId: number;
    code: string;
    name: string;
    category: string;
    stageOrder: number;
    totalEnrollments: number;
    uniqueBeneficiaries: number;
    active: number;
    completed: number;
    placed: number;
    avgScore: number;
  }>;
  districtBreakdown: Array<{
    district: string;
    state: string;
    total: number;
    active: number;
    transitionReady: number;
    placed: number;
    needsFollowUp: number;
  }>;
  stateBreakdown: Array<{
    state: string;
    total: number;
    active: number;
    transitionReady: number;
    placed: number;
    needsFollowUp: number;
  }>;
  monthlyRegistrations: Array<{
    month: string;
    count: number;
  }>;
  monthlyPlacements: Array<{
    month: string;
    count: number;
  }>;
  districts: string[];
  states: string[];
  districtOptions: Array<{
    district: string;
    state: string;
  }>;
}

export interface PaginatedResponse<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface TransitionQueueResponse
  extends PaginatedResponse<TransitionRecommendation> {
  pendingCount: number;
}

export interface RegistrySummary {
  totalBeneficiaries: number;
  activeCount: number;
  transitionReadyCount: number;
  placedCount: number;
  pendingApprovals: number;
  districts: string[];
}

export interface BeneficiarySelfServiceResponse {
  linked: boolean;
  profile: {
    id: number;
    nirmaanId: string;
    fullName: string;
    dateOfBirth: string;
    age: number;
    gender: string;
    guardianName: string | null;
    phone: string | null;
    email?: string | null;
    district: string;
    state: string;
    educationLevel: string;
    householdIncomeBand: string;
    currentStage: string;
    status: string;
    registrationStatus: string;
  } | null;
  enrollments: Array<
    EnrollmentRecord & {
      programDescription?: string;
    }
  >;
  programs: Program[];
  events: Array<{
    id: number;
    beneficiaryId: number;
    programId: number | null;
    programName: string | null;
    eventType: string;
    title: string;
    notes: string | null;
    eventDate: string;
  }>;
}

export interface AdminUserItem {
  id: number;
  uid: string;
  email: string;
  name: string | null;
  role: AppRole;
  accountStatus: AccountStatus;
  roleAssignedBy: string | null;
  roleAssignedAt: string | null;
  createdAt: string | null;
  linkedBeneficiary: {
    id: number;
    nirmaanId: string;
    fullName: string;
    district: string;
    currentStage: string;
    status: string;
  } | null;
}

export interface AdminUsersResponse {
  users: AdminUserItem[];
  unlinkedBeneficiaries: Array<{
    id: number;
    nirmaanId: string;
    fullName: string;
    district: string;
    currentStage: string;
    status: string;
  }>;
}

export interface AuditLogEntry {
  id: number;
  actorUid: string;
  actorEmail: string;
  actorRole: string;
  action: string;
  targetType: string;
  targetId: string;
  details: string | null;
  createdAt: string;
}

export interface RegistryMember {
  id: number;
  registryCode: string;
  fullName: string;
  email: string;
  phone: string | null;
  district: string;
  state: string;
  centerName: string;
  designation: string | null;
  status: AccountStatus;
  firebaseUid: string | null;
  createdAt: string | null;
}

export interface AdminGrantRecord {
  id: number;
  fullName: string;
  email: string;
  designation: string | null;
  status: 'Pending Sign-In' | 'Active' | 'Revoked';
  firebaseUid: string | null;
  grantedByEmail: string;
  activatedAt: string | null;
  createdAt: string | null;
}



