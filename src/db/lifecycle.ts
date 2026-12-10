import {
  and,
  desc,
  eq,
  ilike,
  inArray,
  ne,
  or,
  sql,
} from 'drizzle-orm';
import { db } from './index.ts';
import {
  beneficiaries,
  enrollments,
  lifecycleEvents,
  programs,
  transitionRecommendations,
} from './schema.ts';
import {
  computeRegistrationLockKey,
  findPotentialDuplicateBeneficiaries,
  hashGovtIdIdentifier,
} from './duplicateDetection.ts';
import {
  normalizeMobileNumber,
  normalizeName,
  type DuplicateCheckResponse,
} from '../lib/duplicateDetection.ts';

export class DuplicateConflictError extends Error {
  duplicateResult: DuplicateCheckResponse;

  constructor(duplicateResult: DuplicateCheckResponse) {
    super(
      'Potential duplicate beneficiary detected during final registration check. Please review matching records before proceeding.'
    );
    this.name = 'DuplicateConflictError';
    this.duplicateResult = duplicateResult;
  }
}

export interface CreateBeneficiaryInput {
  fullName: string;
  dateOfBirth: string;
  gender: string;
  guardianName?: string;
  phone?: string;
  email?: string;
  district: string;
  state: string;
  educationLevel: string;
  householdIncomeBand: string;
  govtIdType?: string;
  govtIdNumber?: string;
  govtIdProofName?: string;
  govtIdProofMime?: string;
  govtIdProofData?: string;
  initialProgramCode: string;
  cohort: string;
  centerName: string;
  enrolledDate: string;
  registrationStatus?: 'Approved' | 'Pending Approval';
  createdByUid?: string;
  recordedBy: string;
  duplicateOverride?: {
    confirmedNew: boolean;
    reason?: string;
    acknowledgedCandidateIds?: number[];
  };
  onDuplicateEvaluated?: (result: DuplicateCheckResponse) => void;
}

export interface CreateEnrollmentInput {
  beneficiaryId: number;
  programId: number;
  cohort: string;
  centerName: string;
  enrolledDate: string;
  exitDate?: string | null;
  enrollmentStatus: string;
  attendancePct?: number;
  assessmentScore?: number | null;
  outcomeSummary?: string;
  recordedBy: string;
}

function calculateAge(dob: string): number {
  const birth = new Date(dob);
  if (Number.isNaN(birth.getTime())) return 18;
  const now = new Date();
  let age = now.getFullYear() - birth.getFullYear();
  const m = now.getMonth() - birth.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < birth.getDate())) {
    age--;
  }
  return age;
}

const effectiveRegDateSql = sql<string>`coalesce(
  (select min(${enrollments.enrolledDate}) from ${enrollments} where ${enrollments.beneficiaryId} = ${beneficiaries.id}),
  to_char(${beneficiaries.createdAt}, 'YYYY-MM-DD')
)`;

function buildBeneficiaryConditions(filters: {
  search?: string;
  stage?: string;
  status?: string;
  state?: string;
  district?: string;
  dateFrom?: string;
  dateTo?: string;
}) {
  const conditions = [];

  if (filters.search && filters.search.trim()) {
    const q = `%${filters.search.trim()}%`;
    conditions.push(
      or(
        ilike(beneficiaries.fullName, q),
        ilike(beneficiaries.nirmaanId, q),
        ilike(beneficiaries.district, q)
      )
    );
  }

  if (filters.stage && filters.stage !== 'All') {
    conditions.push(eq(beneficiaries.currentStage, filters.stage));
  }

  if (filters.status && filters.status !== 'All') {
    conditions.push(eq(beneficiaries.status, filters.status));
  }

  if (filters.state && filters.state !== 'All') {
    conditions.push(eq(beneficiaries.state, filters.state));
  }

  if (filters.district && filters.district !== 'All') {
    conditions.push(eq(beneficiaries.district, filters.district));
  }

  if (filters.dateFrom && /^\d{4}-\d{2}-\d{2}$/.test(filters.dateFrom)) {
    conditions.push(sql`${effectiveRegDateSql} >= ${filters.dateFrom}`);
  }

  if (filters.dateTo && /^\d{4}-\d{2}-\d{2}$/.test(filters.dateTo)) {
    conditions.push(sql`${effectiveRegDateSql} <= ${filters.dateTo}`);
  }

  return conditions;
}

export async function listPrograms() {
  try {
    return await db.select().from(programs).orderBy(programs.stageOrder);
  } catch (error) {
    console.error('Database query failed (listPrograms):', error);
    throw new Error('Failed to load programs.', { cause: error });
  }
}

export async function listBeneficiaries(filters: {
  search?: string;
  stage?: string;
  status?: string;
  district?: string;
  page?: number;
  pageSize?: number;
}) {
  try {
    const page = Math.max(1, filters.page || 1);
    const pageSize = Math.min(100, Math.max(1, filters.pageSize || 50));
    const offset = (page - 1) * pageSize;

    const conditions = buildBeneficiaryConditions(filters);
    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

    const [{ total }] = whereClause
      ? await db
          .select({ total: sql<number>`count(*)::int` })
          .from(beneficiaries)
          .where(whereClause)
      : await db
          .select({ total: sql<number>`count(*)::int` })
          .from(beneficiaries);

    const listFields = {
      id: beneficiaries.id,
      nirmaanId: beneficiaries.nirmaanId,
      fullName: beneficiaries.fullName,
      dateOfBirth: beneficiaries.dateOfBirth,
      gender: beneficiaries.gender,
      guardianName: beneficiaries.guardianName,
      phone: beneficiaries.phone,
      email: beneficiaries.email,
      district: beneficiaries.district,
      state: beneficiaries.state,
      educationLevel: beneficiaries.educationLevel,
      householdIncomeBand: beneficiaries.householdIncomeBand,
      donorName: beneficiaries.donorName,
      govtIdType: beneficiaries.govtIdType,
      govtIdNumber: beneficiaries.govtIdNumber,
      govtIdProofName: beneficiaries.govtIdProofName,
      govtIdProofMime: beneficiaries.govtIdProofMime,
      currentStage: beneficiaries.currentStage,
      status: beneficiaries.status,
      registrationStatus: beneficiaries.registrationStatus,
      firebaseUid: beneficiaries.firebaseUid,
      createdByUid: beneficiaries.createdByUid,
      createdAt: beneficiaries.createdAt,
      updatedAt: beneficiaries.updatedAt,
    };

    const rows = whereClause
      ? await db
          .select(listFields)
          .from(beneficiaries)
          .where(whereClause)
          .orderBy(desc(beneficiaries.updatedAt), desc(beneficiaries.id))
          .limit(pageSize)
          .offset(offset)
      : await db
          .select(listFields)
          .from(beneficiaries)
          .orderBy(desc(beneficiaries.updatedAt), desc(beneficiaries.id))
          .limit(pageSize)
          .offset(offset);

    if (rows.length === 0) {
      return {
        items: [],
        total,
        page,
        pageSize,
        totalPages: Math.max(1, Math.ceil(total / pageSize)),
      };
    }

    const pageIds = rows.map((r) => r.id);

    const pageEnrollments = await db
      .select({
        id: enrollments.id,
        beneficiaryId: enrollments.beneficiaryId,
        programId: enrollments.programId,
        programCode: programs.code,
        programName: programs.name,
        stageOrder: programs.stageOrder,
        cohort: enrollments.cohort,
        centerName: enrollments.centerName,
        enrolledDate: enrollments.enrolledDate,
        exitDate: enrollments.exitDate,
        enrollmentStatus: enrollments.enrollmentStatus,
        attendancePct: enrollments.attendancePct,
        assessmentScore: enrollments.assessmentScore,
        outcomeSummary: enrollments.outcomeSummary,
      })
      .from(enrollments)
      .innerJoin(programs, eq(enrollments.programId, programs.id))
      .where(inArray(enrollments.beneficiaryId, pageIds))
      .orderBy(programs.stageOrder, enrollments.enrolledDate);

    const pendingCounts = await db
      .select({
        beneficiaryId: transitionRecommendations.beneficiaryId,
        count: sql<number>`count(*)::int`,
      })
      .from(transitionRecommendations)
      .where(
        and(
          inArray(transitionRecommendations.beneficiaryId, pageIds),
          eq(transitionRecommendations.status, 'Pending Review')
        )
      )
      .groupBy(transitionRecommendations.beneficiaryId);

    const enrollmentsByBeneficiary = new Map<number, typeof pageEnrollments>();
    for (const enr of pageEnrollments) {
      const list = enrollmentsByBeneficiary.get(enr.beneficiaryId) || [];
      list.push(enr);
      enrollmentsByBeneficiary.set(enr.beneficiaryId, list);
    }

    const pendingMap = new Map<number, number>();
    for (const row of pendingCounts) {
      pendingMap.set(row.beneficiaryId, row.count);
    }

    return {
      items: rows.map((b) => ({
        ...b,
        age: calculateAge(b.dateOfBirth),
        enrollments: enrollmentsByBeneficiary.get(b.id) || [],
        pendingTransitionCount: pendingMap.get(b.id) || 0,
      })),
      total,
      page,
      pageSize,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
    };
  } catch (error) {
    console.error('Database query failed (listBeneficiaries):', error);
    throw new Error('Failed to load beneficiary records.', { cause: error });
  }
}

export async function getBeneficiaryDetail(id: number) {
  try {
    const [person] = await db
      .select()
      .from(beneficiaries)
      .where(eq(beneficiaries.id, id));

    if (!person) return null;

    const personEnrollments = await db
      .select({
        id: enrollments.id,
        beneficiaryId: enrollments.beneficiaryId,
        programId: enrollments.programId,
        programCode: programs.code,
        programName: programs.name,
        stageOrder: programs.stageOrder,
        category: programs.category,
        cohort: enrollments.cohort,
        centerName: enrollments.centerName,
        enrolledDate: enrollments.enrolledDate,
        exitDate: enrollments.exitDate,
        enrollmentStatus: enrollments.enrollmentStatus,
        attendancePct: enrollments.attendancePct,
        assessmentScore: enrollments.assessmentScore,
        outcomeSummary: enrollments.outcomeSummary,
      })
      .from(enrollments)
      .innerJoin(programs, eq(enrollments.programId, programs.id))
      .where(eq(enrollments.beneficiaryId, id))
      .orderBy(programs.stageOrder, enrollments.enrolledDate);

    const personEvents = await db
      .select({
        id: lifecycleEvents.id,
        beneficiaryId: lifecycleEvents.beneficiaryId,
        programId: lifecycleEvents.programId,
        programName: programs.name,
        eventType: lifecycleEvents.eventType,
        title: lifecycleEvents.title,
        notes: lifecycleEvents.notes,
        eventDate: lifecycleEvents.eventDate,
        recordedBy: lifecycleEvents.recordedBy,
      })
      .from(lifecycleEvents)
      .leftJoin(programs, eq(lifecycleEvents.programId, programs.id))
      .where(eq(lifecycleEvents.beneficiaryId, id))
      .orderBy(desc(lifecycleEvents.eventDate), desc(lifecycleEvents.id));

    const allPrograms = await db.select().from(programs);
    const programMap = new Map(allPrograms.map((p) => [p.id, p]));

    const rawTransitions = await db
      .select()
      .from(transitionRecommendations)
      .where(eq(transitionRecommendations.beneficiaryId, id))
      .orderBy(desc(transitionRecommendations.createdAt));

    const personTransitions = rawTransitions.map((t) => ({
      ...t,
      fromProgramName: programMap.get(t.fromProgramId)?.name || 'Previous Program',
      toProgramName: programMap.get(t.toProgramId)?.name || 'Next Program',
      toProgramCode: programMap.get(t.toProgramId)?.code || '',
    }));

    return {
      ...person,
      age: calculateAge(person.dateOfBirth),
      enrollments: personEnrollments,
      events: personEvents,
      transitions: personTransitions,
    };
  } catch (error) {
    console.error('Database query failed (getBeneficiaryDetail):', error);
    throw new Error('Failed to load beneficiary profile.', { cause: error });
  }
}

export async function createBeneficiaryWithEnrollment(
  input: CreateBeneficiaryInput
) {
  try {
    const normalizedEmail = input.email?.trim().toLowerCase() || null;
    const normName = normalizeName(input.fullName) || null;
    const normPhone = normalizeMobileNumber(input.phone) || null;
    const idHash = hashGovtIdIdentifier(input.govtIdType, input.govtIdNumber);
    const lockKey = computeRegistrationLockKey(input);

    const created = await db.transaction(async (tx) => {
      // Serialize concurrent registrations for the same identity using a transaction-scoped advisory lock
      await tx.execute(sql`SELECT pg_advisory_xact_lock(${lockKey})`);

      const [program] = await tx
        .select()
        .from(programs)
        .where(eq(programs.code, input.initialProgramCode));

      if (!program) {
        throw new Error('Selected program does not exist.');
      }

      if (normalizedEmail) {
        const [existingEmail] = await tx
          .select({ id: beneficiaries.id })
          .from(beneficiaries)
          .where(eq(beneficiaries.email, normalizedEmail));
        if (existingEmail) {
          throw new Error('A beneficiary with this email address already exists.');
        }
      }

      // Server-side authoritative duplicate check inside the locked transaction
      const duplicateResult = await findPotentialDuplicateBeneficiaries(
        {
          fullName: input.fullName,
          phone: input.phone,
          dateOfBirth: input.dateOfBirth,
          gender: input.gender,
          district: input.district,
          govtIdType: input.govtIdType,
          govtIdNumber: input.govtIdNumber,
        },
        tx
      );
      input.onDuplicateEvaluated?.(duplicateResult);

      if (duplicateResult.hasDuplicates) {
        const ackIds = new Set(
          input.duplicateOverride?.acknowledgedCandidateIds || []
        );
        const allAcknowledged =
          input.duplicateOverride?.confirmedNew === true &&
          duplicateResult.matches.every((m) => ackIds.has(m.beneficiaryId));

        if (!allAcknowledged) {
          throw new DuplicateConflictError(duplicateResult);
        }
      }

      const [{ maxId }] = await tx
        .select({ maxId: sql<number>`coalesce(max(${beneficiaries.id}), 0)::int` })
        .from(beneficiaries);

      const nextSeq = 101 + maxId + 1;
      const nirmaanId = `NRN-${new Date().getFullYear()}-${String(nextSeq).padStart(4, '0')}`;

      const [inserted] = await tx
        .insert(beneficiaries)
        .values({
          nirmaanId,
          fullName: input.fullName.trim(),
          dateOfBirth: input.dateOfBirth,
          gender: input.gender,
          guardianName: input.guardianName?.trim() || null,
          phone: input.phone?.trim() || null,
          email: normalizedEmail,
          district: input.district.trim(),
          state: input.state.trim(),
          educationLevel: input.educationLevel,
          householdIncomeBand: input.householdIncomeBand,
          govtIdType: input.govtIdType?.trim() || null,
          govtIdNumber: input.govtIdNumber?.trim() || null,
          govtIdProofName: input.govtIdProofName?.trim() || null,
          govtIdProofMime: input.govtIdProofMime?.trim() || null,
          govtIdProofData: input.govtIdProofData?.trim() || null,
          normalizedName: normName,
          normalizedPhone: normPhone,
          govtIdNumberHash: idHash,
          currentStage: program.name,
          status: 'Active',
          registrationStatus: input.registrationStatus || 'Approved',
          createdByUid: input.createdByUid || null,
        })
        .returning();

      await tx.insert(enrollments).values({
        beneficiaryId: inserted.id,
        programId: program.id,
        cohort: input.cohort.trim(),
        centerName: input.centerName.trim(),
        enrolledDate: input.enrolledDate,
        enrollmentStatus: 'Active',
        attendancePct: 95,
      });

      await tx.insert(lifecycleEvents).values({
        beneficiaryId: inserted.id,
        programId: program.id,
        eventType: 'Enrollment',
        title: `Unified ID Created & Enrolled in ${program.name}`,
        notes: `Assigned ${nirmaanId} at ${input.centerName.trim()} (${input.cohort.trim()}).${
          input.registrationStatus === 'Pending Approval'
            ? ' Submitted by Registry — pending Administrator approval.'
            : ''
        }`,
        eventDate: input.enrolledDate,
        recordedBy: input.recordedBy,
      });

      return inserted;
    });

    return created;
  } catch (error) {
    if (error instanceof DuplicateConflictError) {
      throw error;
    }
    if (
      error instanceof Error &&
      (error.message.includes('already exists') ||
        error.message === 'Selected program does not exist.')
    ) {
      throw error;
    }
    console.error('Database write failed (createBeneficiaryWithEnrollment):', error);
    throw new Error('Failed to register beneficiary.', { cause: error });
  }
}

export async function addEnrollmentAndEvaluate(input: CreateEnrollmentInput) {
  try {
    const [person] = await db
      .select()
      .from(beneficiaries)
      .where(eq(beneficiaries.id, input.beneficiaryId));
    if (!person) {
      throw new Error('Beneficiary not found.');
    }

    const [program] = await db
      .select()
      .from(programs)
      .where(eq(programs.id, input.programId));
    if (!program) {
      throw new Error('Program not found.');
    }

    const [created] = await db
      .insert(enrollments)
      .values({
        beneficiaryId: input.beneficiaryId,
        programId: input.programId,
        cohort: input.cohort.trim(),
        centerName: input.centerName.trim(),
        enrolledDate: input.enrolledDate,
        exitDate: input.exitDate || null,
        enrollmentStatus: input.enrollmentStatus,
        attendancePct: input.attendancePct ?? 90,
        assessmentScore: input.assessmentScore ?? null,
        outcomeSummary: input.outcomeSummary?.trim() || null,
      })
      .returning();

    const nextStatus =
      input.enrollmentStatus === 'Placed'
        ? 'Placed'
        : input.enrollmentStatus === 'Exited - Ready for Next'
        ? 'Transition Ready'
        : 'Active';

    await db
      .update(beneficiaries)
      .set({
        currentStage: program.name,
        status: nextStatus,
        updatedAt: new Date(),
      })
      .where(eq(beneficiaries.id, input.beneficiaryId));

    await db.insert(lifecycleEvents).values({
      beneficiaryId: input.beneficiaryId,
      programId: program.id,
      eventType:
        input.enrollmentStatus === 'Placed'
          ? 'Placement'
          : input.enrollmentStatus === 'Completed' ||
            input.enrollmentStatus === 'Exited - Ready for Next'
          ? 'Completion'
          : 'Enrollment',
      title: `${program.name}: ${input.enrollmentStatus}`,
      notes:
        input.outcomeSummary?.trim() ||
        `Cohort ${input.cohort} at ${input.centerName}.`,
      eventDate: input.exitDate || input.enrolledDate,
      recordedBy: input.recordedBy,
    });

    if (
      input.enrollmentStatus === 'Completed' ||
      input.enrollmentStatus === 'Exited - Ready for Next'
    ) {
      await evaluateBeneficiaryEligibility(input.beneficiaryId);
    }

    return created;
  } catch (error) {
    console.error('Database write failed (addEnrollmentAndEvaluate):', error);
    throw new Error('Failed to record program enrollment.', { cause: error });
  }
}

export async function updateEnrollmentStatus(
  enrollmentId: number,
  updates: {
    enrollmentStatus: string;
    exitDate?: string | null;
    assessmentScore?: number | null;
    attendancePct?: number | null;
    outcomeSummary?: string | null;
    recordedBy: string;
  }
) {
  try {
    const [existing] = await db
      .select()
      .from(enrollments)
      .where(eq(enrollments.id, enrollmentId));

    if (!existing) {
      throw new Error('Enrollment record not found.');
    }

    const [program] = await db
      .select()
      .from(programs)
      .where(eq(programs.id, existing.programId));

    const [updated] = await db
      .update(enrollments)
      .set({
        enrollmentStatus: updates.enrollmentStatus,
        exitDate:
          updates.exitDate !== undefined ? updates.exitDate : existing.exitDate,
        assessmentScore:
          updates.assessmentScore !== undefined
            ? updates.assessmentScore
            : existing.assessmentScore,
        attendancePct:
          updates.attendancePct !== undefined
            ? updates.attendancePct
            : existing.attendancePct,
        outcomeSummary:
          updates.outcomeSummary !== undefined
            ? updates.outcomeSummary
            : existing.outcomeSummary,
      })
      .where(eq(enrollments.id, enrollmentId))
      .returning();

    const newBeneficiaryStatus =
      updates.enrollmentStatus === 'Placed'
        ? 'Placed'
        : updates.enrollmentStatus === 'Exited - Ready for Next' ||
          updates.enrollmentStatus === 'Completed'
        ? 'Transition Ready'
        : 'Active';

    await db
      .update(beneficiaries)
      .set({
        status: newBeneficiaryStatus,
        updatedAt: new Date(),
      })
      .where(eq(beneficiaries.id, existing.beneficiaryId));

    await db.insert(lifecycleEvents).values({
      beneficiaryId: existing.beneficiaryId,
      programId: existing.programId,
      eventType:
        updates.enrollmentStatus === 'Placed' ? 'Placement' : 'Completion',
      title: `${program?.name || 'Program'} marked as ${updates.enrollmentStatus}`,
      notes: updates.outcomeSummary || undefined,
      eventDate: updates.exitDate || new Date().toISOString().slice(0, 10),
      recordedBy: updates.recordedBy,
    });

    if (
      updates.enrollmentStatus === 'Completed' ||
      updates.enrollmentStatus === 'Exited - Ready for Next'
    ) {
      await evaluateBeneficiaryEligibility(existing.beneficiaryId);
    }

    return updated;
  } catch (error) {
    console.error('Database update failed (updateEnrollmentStatus):', error);
    throw new Error('Failed to update enrollment outcome.', { cause: error });
  }
}

export async function evaluateBeneficiaryEligibility(beneficiaryId: number) {
  try {
    const [person] = await db
      .select()
      .from(beneficiaries)
      .where(eq(beneficiaries.id, beneficiaryId));
    if (!person) return [];

    const allPrograms = await db.select().from(programs);
    const byCode = new Map(allPrograms.map((p) => [p.code, p]));
    const byId = new Map(allPrograms.map((p) => [p.id, p]));

    const personEnrollments = await db
      .select()
      .from(enrollments)
      .where(eq(enrollments.beneficiaryId, beneficiaryId));

    const existingProgramIds = new Set(
      personEnrollments.map((e) => e.programId)
    );
    const existingRecs = await db
      .select()
      .from(transitionRecommendations)
      .where(eq(transitionRecommendations.beneficiaryId, beneficiaryId));

    const age = calculateAge(person.dateOfBirth);
    const createdRecs = [];

    for (const enr of personEnrollments) {
      if (
        enr.enrollmentStatus !== 'Completed' &&
        enr.enrollmentStatus !== 'Exited - Ready for Next'
      ) {
        continue;
      }

      const fromProgram = byId.get(enr.programId);
      if (!fromProgram || !fromProgram.nextProgramCode) continue;

      let targetCode = fromProgram.nextProgramCode;
      if (
        fromProgram.code === 'SCH-ADOPT' &&
        (age < 17 || person.educationLevel.includes('Grade 10'))
      ) {
        targetCode = 'DIG-BRIDGE';
      }

      const toProgram = byCode.get(targetCode);
      if (!toProgram) continue;
      if (existingProgramIds.has(toProgram.id)) continue;

      const alreadyRecommended = existingRecs.some(
        (r) => r.toProgramId === toProgram.id && r.status !== 'Dismissed'
      );
      if (alreadyRecommended) continue;

      if (age < toProgram.minAge - 1) continue;

      const reason = `Exited ${fromProgram.name} (${person.educationLevel}, age ${age}, score ${
        enr.assessmentScore ?? 'N/A'
      }%) — eligible for ${toProgram.name}.`;

      const [rec] = await db
        .insert(transitionRecommendations)
        .values({
          beneficiaryId,
          fromProgramId: fromProgram.id,
          toProgramId: toProgram.id,
          eligibilityReason: reason,
          priority: (enr.assessmentScore ?? 0) >= 85 ? 'High' : 'Medium',
          status: 'Pending Review',
        })
        .returning();

      await db
        .update(beneficiaries)
        .set({ status: 'Transition Ready', updatedAt: new Date() })
        .where(eq(beneficiaries.id, beneficiaryId));

      await db.insert(lifecycleEvents).values({
        beneficiaryId,
        programId: toProgram.id,
        eventType: 'Transition Triggered',
        title: `Eligible for ${toProgram.name}`,
        notes: reason,
        eventDate: new Date().toISOString().slice(0, 10),
        recordedBy: 'Eligibility Engine',
      });

      createdRecs.push(rec);
    }

    return createdRecs;
  } catch (error) {
    console.error('Eligibility evaluation failed:', error);
    throw new Error('Failed to evaluate transition eligibility.', {
      cause: error,
    });
  }
}

export async function runOrganizationWideEligibilityScan() {
  try {
    const allPrograms = await db.select().from(programs);
    const byCode = new Map(allPrograms.map((p) => [p.code, p]));
    const byId = new Map(allPrograms.map((p) => [p.id, p]));

    const [{ scanned }] = await db
      .select({ scanned: sql<number>`count(*)::int` })
      .from(beneficiaries);

    // Bulk query only Completed / Exited enrollments joined with beneficiary metadata
    const candidateEnrollments = await db
      .select({
        beneficiaryId: enrollments.beneficiaryId,
        programId: enrollments.programId,
        assessmentScore: enrollments.assessmentScore,
        dateOfBirth: beneficiaries.dateOfBirth,
        educationLevel: beneficiaries.educationLevel,
      })
      .from(enrollments)
      .innerJoin(beneficiaries, eq(enrollments.beneficiaryId, beneficiaries.id))
      .where(
        or(
          eq(enrollments.enrollmentStatus, 'Completed'),
          eq(enrollments.enrollmentStatus, 'Exited - Ready for Next')
        )
      );

    // Build O(1) lookup sets of existing enrollments and active recommendations
    const allEnrolledPairs = await db
      .select({
        beneficiaryId: enrollments.beneficiaryId,
        programId: enrollments.programId,
      })
      .from(enrollments);

    const enrolledSet = new Set(
      allEnrolledPairs.map((r) => `${r.beneficiaryId}:${r.programId}`)
    );

    const existingRecPairs = await db
      .select({
        beneficiaryId: transitionRecommendations.beneficiaryId,
        toProgramId: transitionRecommendations.toProgramId,
      })
      .from(transitionRecommendations)
      .where(ne(transitionRecommendations.status, 'Dismissed'));

    const recommendedSet = new Set(
      existingRecPairs.map((r) => `${r.beneficiaryId}:${r.toProgramId}`)
    );

    const today = new Date().toISOString().slice(0, 10);
    const newRecs: Array<{
      beneficiaryId: number;
      fromProgramId: number;
      toProgramId: number;
      eligibilityReason: string;
      priority: string;
      status: string;
    }> = [];
    const newEvents: Array<{
      beneficiaryId: number;
      programId: number;
      eventType: string;
      title: string;
      notes: string;
      eventDate: string;
      recordedBy: string;
    }> = [];
    const readyBeneficiaryIds = new Set<number>();

    for (const row of candidateEnrollments) {
      const fromProgram = byId.get(row.programId);
      if (!fromProgram || !fromProgram.nextProgramCode) continue;

      const age = calculateAge(row.dateOfBirth);
      let targetCode = fromProgram.nextProgramCode;
      if (
        fromProgram.code === 'SCH-ADOPT' &&
        (age < 17 || row.educationLevel.includes('Grade 10'))
      ) {
        targetCode = 'DIG-BRIDGE';
      }

      const toProgram = byCode.get(targetCode);
      if (!toProgram) continue;
      if (age < toProgram.minAge - 1) continue;

      const pairKey = `${row.beneficiaryId}:${toProgram.id}`;
      if (enrolledSet.has(pairKey) || recommendedSet.has(pairKey)) continue;

      recommendedSet.add(pairKey);
      readyBeneficiaryIds.add(row.beneficiaryId);

      const reason = `Exited ${fromProgram.name} (${row.educationLevel}, age ${age}, score ${
        row.assessmentScore ?? 'N/A'
      }%) — eligible for ${toProgram.name}.`;

      newRecs.push({
        beneficiaryId: row.beneficiaryId,
        fromProgramId: fromProgram.id,
        toProgramId: toProgram.id,
        eligibilityReason: reason,
        priority: (row.assessmentScore ?? 0) >= 85 ? 'High' : 'Medium',
        status: 'Pending Review',
      });

      newEvents.push({
        beneficiaryId: row.beneficiaryId,
        programId: toProgram.id,
        eventType: 'Transition Triggered',
        title: `Eligible for ${toProgram.name}`,
        notes: reason,
        eventDate: today,
        recordedBy: 'Eligibility Engine',
      });
    }

    const CHUNK = 500;
    for (let i = 0; i < newRecs.length; i += CHUNK) {
      await db
        .insert(transitionRecommendations)
        .values(newRecs.slice(i, i + CHUNK));
    }
    for (let i = 0; i < newEvents.length; i += CHUNK) {
      await db.insert(lifecycleEvents).values(newEvents.slice(i, i + CHUNK));
    }
    const idList = Array.from(readyBeneficiaryIds);
    for (let i = 0; i < idList.length; i += CHUNK) {
      await db
        .update(beneficiaries)
        .set({ status: 'Transition Ready', updatedAt: new Date() })
        .where(inArray(beneficiaries.id, idList.slice(i, i + CHUNK)));
    }

    return { scanned, generated: newRecs.length };
  } catch (error) {
    console.error('Organization eligibility scan failed:', error);
    throw new Error('Failed to scan organization-wide eligibility.', {
      cause: error,
    });
  }
}

export async function listTransitions(options: {
  statusFilter?: string;
  page?: number;
  pageSize?: number;
}) {
  try {
    const page = Math.max(1, options.page || 1);
    const pageSize = Math.min(100, Math.max(1, options.pageSize || 50));
    const offset = (page - 1) * pageSize;

    const allPrograms = await db.select().from(programs);
    const programMap = new Map(allPrograms.map((p) => [p.id, p]));

    const whereClause =
      options.statusFilter && options.statusFilter !== 'All'
        ? eq(transitionRecommendations.status, options.statusFilter)
        : undefined;

    const [{ total }] = whereClause
      ? await db
          .select({ total: sql<number>`count(*)::int` })
          .from(transitionRecommendations)
          .where(whereClause)
      : await db
          .select({ total: sql<number>`count(*)::int` })
          .from(transitionRecommendations);

    const [{ pendingCount }] = await db
      .select({ pendingCount: sql<number>`count(*)::int` })
      .from(transitionRecommendations)
      .where(eq(transitionRecommendations.status, 'Pending Review'));

    const baseQuery = db
      .select({
        id: transitionRecommendations.id,
        beneficiaryId: transitionRecommendations.beneficiaryId,
        nirmaanId: beneficiaries.nirmaanId,
        fullName: beneficiaries.fullName,
        district: beneficiaries.district,
        state: beneficiaries.state,
        educationLevel: beneficiaries.educationLevel,
        dateOfBirth: beneficiaries.dateOfBirth,
        fromProgramId: transitionRecommendations.fromProgramId,
        toProgramId: transitionRecommendations.toProgramId,
        eligibilityReason: transitionRecommendations.eligibilityReason,
        priority: transitionRecommendations.priority,
        status: transitionRecommendations.status,
        notes: transitionRecommendations.notes,
        createdAt: transitionRecommendations.createdAt,
      })
      .from(transitionRecommendations)
      .innerJoin(
        beneficiaries,
        eq(transitionRecommendations.beneficiaryId, beneficiaries.id)
      );

    const rows = whereClause
      ? await baseQuery
          .where(whereClause)
          .orderBy(desc(transitionRecommendations.createdAt), desc(transitionRecommendations.id))
          .limit(pageSize)
          .offset(offset)
      : await baseQuery
          .orderBy(desc(transitionRecommendations.createdAt), desc(transitionRecommendations.id))
          .limit(pageSize)
          .offset(offset);

    return {
      items: rows.map((r) => ({
        ...r,
        age: calculateAge(r.dateOfBirth),
        fromProgramName: programMap.get(r.fromProgramId)?.name || 'Unknown',
        toProgramName: programMap.get(r.toProgramId)?.name || 'Unknown',
        toProgramCode: programMap.get(r.toProgramId)?.code || '',
      })),
      total,
      pendingCount,
      page,
      pageSize,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
    };
  } catch (error) {
    console.error('Database query failed (listTransitions):', error);
    throw new Error('Failed to load transition queue.', { cause: error });
  }
}

export async function processTransitionAction(
  transitionId: number,
  action: 'refer' | 'enroll' | 'dismiss',
  payload: {
    cohort?: string;
    centerName?: string;
    notes?: string;
    reviewerUid?: string;
    reviewerName: string;
  }
) {
  try {
    const [rec] = await db
      .select()
      .from(transitionRecommendations)
      .where(eq(transitionRecommendations.id, transitionId));

    if (!rec) {
      throw new Error('Transition recommendation not found.');
    }

    const [toProgram] = await db
      .select()
      .from(programs)
      .where(eq(programs.id, rec.toProgramId));

    const [person] = await db
      .select()
      .from(beneficiaries)
      .where(eq(beneficiaries.id, rec.beneficiaryId));

    if (!toProgram || !person) {
      throw new Error('Related program or beneficiary missing.');
    }

    const today = new Date().toISOString().slice(0, 10);

    if (action === 'dismiss') {
      const [updated] = await db
        .update(transitionRecommendations)
        .set({
          status: 'Dismissed',
          notes: payload.notes || rec.notes,
          reviewedByUid: payload.reviewerUid || null,
          updatedAt: new Date(),
        })
        .where(eq(transitionRecommendations.id, transitionId))
        .returning();
      return updated;
    }

    if (action === 'refer') {
      const [updated] = await db
        .update(transitionRecommendations)
        .set({
          status: 'Referred',
          notes: payload.notes || rec.notes,
          reviewedByUid: payload.reviewerUid || null,
          updatedAt: new Date(),
        })
        .where(eq(transitionRecommendations.id, transitionId))
        .returning();

      await db.insert(lifecycleEvents).values({
        beneficiaryId: rec.beneficiaryId,
        programId: toProgram.id,
        eventType: 'Counseling',
        title: `Referred to ${toProgram.name}`,
        notes: payload.notes || 'Coordinator initiated transition outreach.',
        eventDate: today,
        recordedBy: payload.reviewerName,
      });

      return updated;
    }

    const cohort =
      payload.cohort?.trim() || `${new Date().getFullYear()} Q4 Cohort`;
    const centerName =
      payload.centerName?.trim() || `Nirmaan ${person.district} Center`;

    await db.insert(enrollments).values({
      beneficiaryId: rec.beneficiaryId,
      programId: toProgram.id,
      cohort,
      centerName,
      enrolledDate: today,
      enrollmentStatus: 'Active',
      attendancePct: 95,
    });

    await db
      .update(beneficiaries)
      .set({
        currentStage: toProgram.name,
        status: 'Active',
        updatedAt: new Date(),
      })
      .where(eq(beneficiaries.id, rec.beneficiaryId));

    const [updated] = await db
      .update(transitionRecommendations)
      .set({
        status: 'Enrolled',
        notes:
          payload.notes ||
          `Enrolled in ${toProgram.name} (${cohort} at ${centerName}).`,
        reviewedByUid: payload.reviewerUid || null,
        updatedAt: new Date(),
      })
      .where(eq(transitionRecommendations.id, transitionId))
      .returning();

    await db.insert(lifecycleEvents).values({
      beneficiaryId: rec.beneficiaryId,
      programId: toProgram.id,
      eventType: 'Enrollment',
      title: `Transitioned to ${toProgram.name}`,
      notes: `Approved and enrolled in ${cohort} at ${centerName}.`,
      eventDate: today,
      recordedBy: payload.reviewerName,
    });

    return updated;
  } catch (error) {
    console.error('Database write failed (processTransitionAction):', error);
    throw new Error('Failed to process transition action.', { cause: error });
  }
}

export async function logBeneficiaryEvent(input: {
  beneficiaryId: number;
  programId?: number | null;
  eventType: string;
  title: string;
  notes?: string;
  eventDate: string;
  recordedBy: string;
}) {
  try {
    const [created] = await db
      .insert(lifecycleEvents)
      .values({
        beneficiaryId: input.beneficiaryId,
        programId: input.programId || null,
        eventType: input.eventType,
        title: input.title.trim(),
        notes: input.notes?.trim() || null,
        eventDate: input.eventDate,
        recordedBy: input.recordedBy,
      })
      .returning();
    return created;
  } catch (error) {
    console.error('Database write failed (logBeneficiaryEvent):', error);
    throw new Error('Failed to log lifecycle event.', { cause: error });
  }
}

export async function getReportingSummary(filters: {
  state?: string;
  district?: string;
  stage?: string;
  status?: string;
  dateFrom?: string;
  dateTo?: string;
}) {
  try {
    const conditions = buildBeneficiaryConditions({
      state: filters.state,
      district: filters.district,
      stage: filters.stage,
      status: filters.status,
      dateFrom: filters.dateFrom,
      dateTo: filters.dateTo,
    });
    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

    // 1. SQL KPI aggregation on beneficiaries
    const kpiQuery = db
      .select({
        totalBeneficiaries: sql<number>`count(*)::int`,
        activeBeneficiaries: sql<number>`count(*) filter (where ${beneficiaries.status} = 'Active')::int`,
        transitionReady: sql<number>`count(*) filter (where ${beneficiaries.status} = 'Transition Ready')::int`,
        placedBeneficiaries: sql<number>`count(*) filter (where ${beneficiaries.status} = 'Placed')::int`,
        needsFollowUpBeneficiaries: sql<number>`count(*) filter (where ${beneficiaries.status} = 'Needs Follow-up')::int`,
        unmappedGeographyCount: sql<number>`count(*) filter (where trim(coalesce(${beneficiaries.district}, '')) = '' or trim(coalesce(${beneficiaries.state}, '')) = '')::int`,
      })
      .from(beneficiaries);

    const [kpiRow] = whereClause
      ? await kpiQuery.where(whereClause)
      : await kpiQuery;

    // 2. SQL GROUP BY aggregation for multi-program beneficiaries (2+ enrollments)
    const multiProgramQuery = db
      .select({
        beneficiaryId: enrollments.beneficiaryId,
      })
      .from(enrollments)
      .innerJoin(beneficiaries, eq(enrollments.beneficiaryId, beneficiaries.id));

    const multiRows = whereClause
      ? await multiProgramQuery
          .where(whereClause)
          .groupBy(enrollments.beneficiaryId)
          .having(sql`count(*) >= 2`)
      : await multiProgramQuery
          .groupBy(enrollments.beneficiaryId)
          .having(sql`count(*) >= 2`);

    // 3. SQL aggregation on transition_recommendations within filtered beneficiary scope
    const transitionAggQuery = db
      .select({
        pendingReviews: sql<number>`count(*) filter (where ${transitionRecommendations.status} = 'Pending Review')::int`,
        completedTransitions: sql<number>`count(*) filter (where ${transitionRecommendations.status} = 'Enrolled')::int`,
      })
      .from(transitionRecommendations)
      .innerJoin(
        beneficiaries,
        eq(transitionRecommendations.beneficiaryId, beneficiaries.id)
      );

    const [transAgg] = whereClause
      ? await transitionAggQuery.where(whereClause)
      : await transitionAggQuery;

    // 4. SQL GROUP BY program breakdown (tracks both unique beneficiaries & enrollment records)
    const scopedJoinCondition = whereClause
      ? and(eq(enrollments.beneficiaryId, beneficiaries.id), whereClause)
      : eq(enrollments.beneficiaryId, beneficiaries.id);

    const programBreakdown = await db
      .select({
        programId: programs.id,
        code: programs.code,
        name: programs.name,
        category: programs.category,
        stageOrder: programs.stageOrder,
        totalEnrollments: sql<number>`count(${beneficiaries.id})::int`,
        uniqueBeneficiaries: sql<number>`count(distinct ${beneficiaries.id})::int`,
        active: sql<number>`count(${beneficiaries.id}) filter (where ${enrollments.enrollmentStatus} = 'Active')::int`,
        completed: sql<number>`count(${beneficiaries.id}) filter (where ${enrollments.enrollmentStatus} in ('Completed', 'Exited - Ready for Next', 'Placed'))::int`,
        placed: sql<number>`count(${beneficiaries.id}) filter (where ${enrollments.enrollmentStatus} = 'Placed')::int`,
        avgScore: sql<number>`coalesce(round(avg(${enrollments.assessmentScore}) filter (where ${beneficiaries.id} is not null))::int, 0)`,
      })
      .from(programs)
      .leftJoin(enrollments, eq(programs.id, enrollments.programId))
      .leftJoin(beneficiaries, scopedJoinCondition)
      .groupBy(programs.id)
      .orderBy(programs.stageOrder);

    // 5. SQL GROUP BY district breakdown
    const districtQuery = db
      .select({
        district: beneficiaries.district,
        state: beneficiaries.state,
        total: sql<number>`count(*)::int`,
        active: sql<number>`count(*) filter (where ${beneficiaries.status} = 'Active')::int`,
        transitionReady: sql<number>`count(*) filter (where ${beneficiaries.status} = 'Transition Ready')::int`,
        placed: sql<number>`count(*) filter (where ${beneficiaries.status} = 'Placed')::int`,
        needsFollowUp: sql<number>`count(*) filter (where ${beneficiaries.status} = 'Needs Follow-up')::int`,
      })
      .from(beneficiaries);

    const districtBreakdown = whereClause
      ? await districtQuery
          .where(whereClause)
          .groupBy(beneficiaries.district, beneficiaries.state)
          .orderBy(desc(sql`count(*)`))
      : await districtQuery
          .groupBy(beneficiaries.district, beneficiaries.state)
          .orderBy(desc(sql`count(*)`));

    // 6. SQL GROUP BY state breakdown
    const stateQuery = db
      .select({
        state: beneficiaries.state,
        total: sql<number>`count(*)::int`,
        active: sql<number>`count(*) filter (where ${beneficiaries.status} = 'Active')::int`,
        transitionReady: sql<number>`count(*) filter (where ${beneficiaries.status} = 'Transition Ready')::int`,
        placed: sql<number>`count(*) filter (where ${beneficiaries.status} = 'Placed')::int`,
        needsFollowUp: sql<number>`count(*) filter (where ${beneficiaries.status} = 'Needs Follow-up')::int`,
      })
      .from(beneficiaries);

    const stateBreakdown = whereClause
      ? await stateQuery
          .where(whereClause)
          .groupBy(beneficiaries.state)
          .orderBy(desc(sql`count(*)`))
      : await stateQuery
          .groupBy(beneficiaries.state)
          .orderBy(desc(sql`count(*)`));

    // 7. Monthly registration trends (unique beneficiaries grouped by effective registration month)
    const monthExpr = sql<string>`substring(${effectiveRegDateSql} from 1 for 7)`;
    const monthlyRegQuery = db
      .select({
        month: monthExpr,
        count: sql<number>`count(*)::int`,
      })
      .from(beneficiaries);

    const monthlyRegistrations = whereClause
      ? await monthlyRegQuery.where(whereClause).groupBy(monthExpr).orderBy(monthExpr)
      : await monthlyRegQuery.groupBy(monthExpr).orderBy(monthExpr);

    // 8. Monthly placement trends (Placed enrollment outcomes over time)
    const placementMonthExpr = sql<string>`substring(coalesce(nullif(${enrollments.exitDate}, ''), ${enrollments.enrolledDate}) from 1 for 7)`;
    const placementConditions = [eq(enrollments.enrollmentStatus, 'Placed')];
    if (whereClause) placementConditions.push(whereClause);

    const monthlyPlacements = await db
      .select({
        month: placementMonthExpr,
        count: sql<number>`count(*)::int`,
      })
      .from(enrollments)
      .innerJoin(beneficiaries, eq(enrollments.beneficiaryId, beneficiaries.id))
      .where(and(...placementConditions))
      .groupBy(placementMonthExpr)
      .orderBy(placementMonthExpr);

    const totalPlacementEnrollments = monthlyPlacements.reduce(
      (sum, row) => sum + (row.count || 0),
      0
    );

    // 9. Distinct districts & states for filter dropdowns
    const geoOptionRows = await db
      .selectDistinct({
        district: beneficiaries.district,
        state: beneficiaries.state,
      })
      .from(beneficiaries)
      .orderBy(beneficiaries.state, beneficiaries.district);

    const districts = Array.from(
      new Set(geoOptionRows.map((d) => d.district).filter((v) => v && v.trim() !== ''))
    ).sort();
    const states = Array.from(
      new Set(geoOptionRows.map((d) => d.state).filter((v) => v && v.trim() !== ''))
    ).sort();

    return {
      kpis: {
        totalBeneficiaries: kpiRow?.totalBeneficiaries || 0,
        activeBeneficiaries: kpiRow?.activeBeneficiaries || 0,
        multiProgramBeneficiaries: multiRows.length,
        transitionReady: kpiRow?.transitionReady || 0,
        placedBeneficiaries: kpiRow?.placedBeneficiaries || 0,
        needsFollowUpBeneficiaries: kpiRow?.needsFollowUpBeneficiaries || 0,
        pendingReviews: transAgg?.pendingReviews || 0,
        completedTransitions: transAgg?.completedTransitions || 0,
        unmappedGeographyCount: kpiRow?.unmappedGeographyCount || 0,
        totalPlacementEnrollments,
      },
      programBreakdown,
      districtBreakdown,
      stateBreakdown,
      monthlyRegistrations,
      monthlyPlacements,
      districts,
      states,
      districtOptions: geoOptionRows.filter(
        (row) => row.district.trim() !== '' || row.state.trim() !== ''
      ),
    };
  } catch (error) {
    console.error('Database query failed (getReportingSummary):', error);
    throw new Error('Failed to generate impact report.', { cause: error });
  }
}

export async function exportBeneficiariesBatch(
  filters: {
    state?: string;
    district?: string;
    stage?: string;
    status?: string;
    dateFrom?: string;
    dateTo?: string;
  },
  offset: number,
  limit: number
) {
  try {
    const conditions = buildBeneficiaryConditions({
      state: filters.state,
      district: filters.district,
      stage: filters.stage,
      status: filters.status,
      dateFrom: filters.dateFrom,
      dateTo: filters.dateTo,
    });
    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

    const rows = whereClause
      ? await db
          .select()
          .from(beneficiaries)
          .where(whereClause)
          .orderBy(beneficiaries.id)
          .limit(limit)
          .offset(offset)
      : await db
          .select()
          .from(beneficiaries)
          .orderBy(beneficiaries.id)
          .limit(limit)
          .offset(offset);

    if (rows.length === 0) return [];

    const ids = rows.map((r) => r.id);
    const batchEnrollments = await db
      .select({
        beneficiaryId: enrollments.beneficiaryId,
        programName: programs.name,
        stageOrder: programs.stageOrder,
      })
      .from(enrollments)
      .innerJoin(programs, eq(enrollments.programId, programs.id))
      .where(inArray(enrollments.beneficiaryId, ids))
      .orderBy(programs.stageOrder, enrollments.enrolledDate);

    const journeyMap = new Map<number, string[]>();
    for (const enr of batchEnrollments) {
      const arr = journeyMap.get(enr.beneficiaryId) || [];
      arr.push(enr.programName);
      journeyMap.set(enr.beneficiaryId, arr);
    }

    return rows.map((b) => ({
      nirmaanId: b.nirmaanId,
      fullName: b.fullName,
      age: calculateAge(b.dateOfBirth),
      gender: b.gender,
      district: b.district,
      state: b.state,
      educationLevel: b.educationLevel,
      currentStage: b.currentStage,
      status: b.status,
      journey: (journeyMap.get(b.id) || [b.currentStage]).join(' -> '),
    }));
  } catch (error) {
    console.error('Database query failed (exportBeneficiariesBatch):', error);
    throw new Error('Failed to export beneficiary records.', { cause: error });
  }
}

export async function updateBeneficiaryProfile(
  beneficiaryId: number,
  updates: {
    fullName?: string;
    dateOfBirth?: string;
    gender?: string;
    guardianName?: string | null;
    phone?: string | null;
    email?: string | null;
    district?: string;
    state?: string;
    educationLevel?: string;
    householdIncomeBand?: string;
    donorName?: string | null;
    status?: string;
    registrationStatus?: string;
    recordedBy: string;
  }
) {
  const [existing] = await db
    .select()
    .from(beneficiaries)
    .where(eq(beneficiaries.id, beneficiaryId));

  if (!existing) {
    throw new Error('Beneficiary not found.');
  }

  let nextEmail = existing.email;
  if (updates.email !== undefined) {
    nextEmail = updates.email?.trim().toLowerCase() || null;
    if (nextEmail) {
      const [conflict] = await db
        .select({ id: beneficiaries.id })
        .from(beneficiaries)
        .where(
          and(eq(beneficiaries.email, nextEmail), ne(beneficiaries.id, beneficiaryId))
        );
      if (conflict) {
        throw new Error('A beneficiary with this email address already exists.');
      }
    }
  }

  const nextFullName = updates.fullName?.trim() || existing.fullName;
  const nextPhone =
    updates.phone !== undefined ? updates.phone?.trim() || null : existing.phone;

  const [updated] = await db
    .update(beneficiaries)
    .set({
      fullName: nextFullName,
      normalizedName: normalizeName(nextFullName) || null,
      dateOfBirth: updates.dateOfBirth || existing.dateOfBirth,
      gender: updates.gender || existing.gender,
      guardianName:
        updates.guardianName !== undefined
          ? updates.guardianName?.trim() || null
          : existing.guardianName,
      phone: nextPhone,
      normalizedPhone: normalizeMobileNumber(nextPhone) || null,
      email: nextEmail,
      district: updates.district?.trim() || existing.district,
      state: updates.state?.trim() || existing.state,
      educationLevel: updates.educationLevel || existing.educationLevel,
      householdIncomeBand:
        updates.householdIncomeBand || existing.householdIncomeBand,
      donorName:
        updates.donorName !== undefined
          ? updates.donorName?.trim() || null
          : existing.donorName,
      status: updates.status || existing.status,
      registrationStatus:
        updates.registrationStatus || existing.registrationStatus,
      updatedAt: new Date(),
    })
    .where(eq(beneficiaries.id, beneficiaryId))
    .returning();

  await db.insert(lifecycleEvents).values({
    beneficiaryId,
    programId: null,
    eventType: 'Profile Updated',
    title: 'Beneficiary Profile Updated',
    notes: 'Profile details updated by administrator.',
    eventDate: new Date().toISOString().slice(0, 10),
    recordedBy: updates.recordedBy,
  });

  return updated;
}

export async function approveBeneficiaryRegistration(
  beneficiaryId: number,
  recordedBy: string,
  donorName?: string | null
) {
  const [existing] = await db
    .select()
    .from(beneficiaries)
    .where(eq(beneficiaries.id, beneficiaryId));

  if (!existing) {
    throw new Error('Beneficiary not found.');
  }

  const nextDonorName =
    donorName !== undefined
      ? donorName?.trim() || null
      : existing.donorName;

  const [updated] = await db
    .update(beneficiaries)
    .set({
      registrationStatus: 'Approved',
      status:
        existing.registrationStatus === 'Rejected' && existing.status === 'Rejected'
          ? 'Active'
          : existing.status,
      donorName: nextDonorName,
      updatedAt: new Date(),
    })
    .where(eq(beneficiaries.id, beneficiaryId))
    .returning();

  await db.insert(lifecycleEvents).values({
    beneficiaryId,
    programId: null,
    eventType: 'Registration Approved',
    title: 'Beneficiary Registration Approved',
    notes: `Unified Nirmaan ID ${existing.nirmaanId} approved for lifecycle tracking.`,
    eventDate: new Date().toISOString().slice(0, 10),
    recordedBy,
  });

  return updated;
}

export async function rejectBeneficiaryRegistration(
  beneficiaryId: number,
  recordedBy: string,
  reason?: string | null
) {
  const today = new Date().toISOString().slice(0, 10);
  const trimmedReason = reason?.trim().slice(0, 240) || '';

  return db.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(beneficiaries)
      .where(eq(beneficiaries.id, beneficiaryId));

    if (!existing) {
      throw new Error('Beneficiary not found.');
    }

    if (existing.registrationStatus === 'Rejected') {
      throw new Error('Beneficiary registration is already rejected.');
    }

    const [updated] = await tx
      .update(beneficiaries)
      .set({
        registrationStatus: 'Rejected',
        status: 'Rejected',
        firebaseUid: null,
        updatedAt: new Date(),
      })
      .where(eq(beneficiaries.id, beneficiaryId))
      .returning();

    await tx
      .update(enrollments)
      .set({
        enrollmentStatus: 'Dropped',
        exitDate: today,
        outcomeSummary: trimmedReason
          ? `Registration rejected: ${trimmedReason}`
          : 'Registration rejected by administrator.',
      })
      .where(
        and(
          eq(enrollments.beneficiaryId, beneficiaryId),
          eq(enrollments.enrollmentStatus, 'Active')
        )
      );

    await tx.insert(lifecycleEvents).values({
      beneficiaryId,
      programId: null,
      eventType: 'Registration Rejected',
      title: 'Beneficiary Registration Rejected',
      notes: trimmedReason
        ? `Unified Nirmaan ID ${existing.nirmaanId} registration rejected. Reason: ${trimmedReason}`
        : `Unified Nirmaan ID ${existing.nirmaanId} registration rejected by administrator.`,
      eventDate: today,
      recordedBy,
    });

    return updated;
  });
}

export async function getRegistrySummary() {
  const [counts] = await db
    .select({
      totalBeneficiaries: sql<number>`count(*)::int`,
      activeCount: sql<number>`count(*) filter (where ${beneficiaries.status} = 'Active')::int`,
      transitionReadyCount: sql<number>`count(*) filter (where ${beneficiaries.status} = 'Transition Ready')::int`,
      placedCount: sql<number>`count(*) filter (where ${beneficiaries.status} = 'Placed')::int`,
      pendingApprovals: sql<number>`count(*) filter (where ${beneficiaries.registrationStatus} = 'Pending Approval')::int`,
    })
    .from(beneficiaries);

  const districtRows = await db
    .selectDistinct({ district: beneficiaries.district })
    .from(beneficiaries)
    .orderBy(beneficiaries.district);

  return {
    totalBeneficiaries: counts?.totalBeneficiaries || 0,
    activeCount: counts?.activeCount || 0,
    transitionReadyCount: counts?.transitionReadyCount || 0,
    placedCount: counts?.placedCount || 0,
    pendingApprovals: counts?.pendingApprovals || 0,
    districts: districtRows.map((d) => d.district),
  };
}

export async function getBeneficiarySelfService(beneficiaryId: number) {
  const [person] = await db
    .select({
      id: beneficiaries.id,
      nirmaanId: beneficiaries.nirmaanId,
      fullName: beneficiaries.fullName,
      dateOfBirth: beneficiaries.dateOfBirth,
      gender: beneficiaries.gender,
      guardianName: beneficiaries.guardianName,
      phone: beneficiaries.phone,
      email: beneficiaries.email,
      district: beneficiaries.district,
      state: beneficiaries.state,
      educationLevel: beneficiaries.educationLevel,
      householdIncomeBand: beneficiaries.householdIncomeBand,
      govtIdType: beneficiaries.govtIdType,
      govtIdNumber: beneficiaries.govtIdNumber,
      govtIdProofName: beneficiaries.govtIdProofName,
      govtIdProofMime: beneficiaries.govtIdProofMime,
      currentStage: beneficiaries.currentStage,
      status: beneficiaries.status,
      registrationStatus: beneficiaries.registrationStatus,
    })
    .from(beneficiaries)
    .where(eq(beneficiaries.id, beneficiaryId));

  if (!person) return null;

  const myEnrollments = await db
    .select({
      id: enrollments.id,
      beneficiaryId: enrollments.beneficiaryId,
      programId: enrollments.programId,
      programCode: programs.code,
      programName: programs.name,
      stageOrder: programs.stageOrder,
      category: programs.category,
      programDescription: programs.description,
      cohort: enrollments.cohort,
      centerName: enrollments.centerName,
      enrolledDate: enrollments.enrolledDate,
      exitDate: enrollments.exitDate,
      enrollmentStatus: enrollments.enrollmentStatus,
      attendancePct: enrollments.attendancePct,
      assessmentScore: enrollments.assessmentScore,
      outcomeSummary: enrollments.outcomeSummary,
    })
    .from(enrollments)
    .innerJoin(programs, eq(enrollments.programId, programs.id))
    .where(eq(enrollments.beneficiaryId, beneficiaryId))
    .orderBy(programs.stageOrder, enrollments.enrolledDate);

  const enrolledProgramIds = Array.from(new Set(myEnrollments.map((e) => e.programId)));
  const myPrograms =
    enrolledProgramIds.length > 0
      ? await db
          .select({
            id: programs.id,
            code: programs.code,
            name: programs.name,
            stageOrder: programs.stageOrder,
            category: programs.category,
            minAge: programs.minAge,
            maxAge: programs.maxAge,
            description: programs.description,
            nextProgramCode: programs.nextProgramCode,
            eligibilityCriteria: programs.eligibilityCriteria,
          })
          .from(programs)
          .where(inArray(programs.id, enrolledProgramIds))
          .orderBy(programs.stageOrder)
      : [];

  const myEvents = await db
    .select({
      id: lifecycleEvents.id,
      beneficiaryId: lifecycleEvents.beneficiaryId,
      programId: lifecycleEvents.programId,
      programName: programs.name,
      eventType: lifecycleEvents.eventType,
      title: lifecycleEvents.title,
      notes: lifecycleEvents.notes,
      eventDate: lifecycleEvents.eventDate,
    })
    .from(lifecycleEvents)
    .leftJoin(programs, eq(lifecycleEvents.programId, programs.id))
    .where(
      and(
        eq(lifecycleEvents.beneficiaryId, beneficiaryId),
        ne(lifecycleEvents.eventType, 'Account Linked'),
        ne(lifecycleEvents.eventType, 'Account Unlinked')
      )
    )
    .orderBy(desc(lifecycleEvents.eventDate), desc(lifecycleEvents.id));

  return {
    profile: {
      ...person,
      age: calculateAge(person.dateOfBirth),
    },
    enrollments: myEnrollments,
    programs: myPrograms,
    events: myEvents,
  };
}
