import express from 'express';
import path from 'path';
import * as dotenv from 'dotenv';
import {
  requireAdmin,
  requireAuth,
  requireBeneficiary,
  requireOwnBeneficiaryRecord,
  requireRegistryOrAdmin,
  type AuthRequest,
} from './src/middleware/auth.ts';
import {
  addEnrollmentAndEvaluate,
  approveBeneficiaryRegistration,
  createBeneficiaryWithEnrollment,
  DuplicateConflictError,
  exportBeneficiariesBatch,
  getBeneficiaryDetail,
  getBeneficiarySelfService,
  getRegistrySummary,
  getReportingSummary,
  listBeneficiaries,
  listPrograms,
  listTransitions,
  logBeneficiaryEvent,
  processTransitionAction,
  rejectBeneficiaryRegistration,
  runOrganizationWideEligibilityScan,
  updateBeneficiaryProfile,
  updateEnrollmentStatus,
} from './src/db/lifecycle.ts';
import {
  createRegistryUser,
  grantAdminAccess,
  linkBeneficiaryToUser,
  listAdminGrants,
  listAuditLogs,
  listRegistryUsers,
  listUsersWithAssociations,
  recordAuditLog,
  revokeAdminAccess,
  updateRegistryUserStatus,
  updateUserRoleAndStatus,
  VALID_ACCOUNT_STATUSES,
  VALID_ROLES,
  type AccountStatus,
  type AppRole,
} from './src/db/users.ts';
import { findPotentialDuplicateBeneficiaries } from './src/db/duplicateDetection.ts';
import type { DuplicateCheckResponse } from './src/lib/duplicateDetection.ts';
import {
  isValidEmail,
  validateAdminGrantInput,
  validateBeneficiaryRegistrationInput,
  validateOptionalDonorName,
  validateRegistryInput,
} from './src/lib/validation.ts';

dotenv.config();

const app = express();
const PORT = Number(process.env.PORT || 3000);

app.use((_req, res, next) => {
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
  next();
});
app.use(express.json({ limit: '5mb' }));

app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

app.get('/api/me', requireAuth, (req: AuthRequest, res) => {
  const profile = req.authUser!;
  const requestedPortal =
    typeof req.query.portal === 'string' ? req.query.portal : undefined;

  if (requestedPortal) {
    if (!VALID_ROLES.includes(requestedPortal as AppRole)) {
      return res.status(400).json({ error: 'Invalid portal role.' });
    }
    if (profile.role !== requestedPortal) {
      return res.status(403).json({
        error: `Access restricted: ${profile.email} is assigned the ${profile.role} role and cannot sign in through the ${requestedPortal} portal.`,
      });
    }
  }

  res.json({
    uid: profile.uid,
    email: profile.email,
    name: profile.name,
    role: profile.role,
    accountStatus: profile.accountStatus,
    beneficiaryId: profile.beneficiaryId,
    linkedBeneficiary: profile.linkedBeneficiary,
  });
});

app.get('/api/programs', requireAuth, requireRegistryOrAdmin, async (_req, res) => {
  try {
    const data = await listPrograms();
    res.json(data);
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to load programs.';
    res.status(500).json({ error: message });
  }
});

app.get('/api/registry/summary', requireAuth, requireRegistryOrAdmin, async (_req, res) => {
  try {
    const data = await getRegistrySummary();
    res.json(data);
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to load registry summary.';
    res.status(500).json({ error: message });
  }
});

app.get('/api/beneficiaries', requireAuth, requireRegistryOrAdmin, async (req, res) => {
  try {
    const search = typeof req.query.search === 'string' ? req.query.search : undefined;
    const stage = typeof req.query.stage === 'string' ? req.query.stage : undefined;
    const status = typeof req.query.status === 'string' ? req.query.status : undefined;
    const district = typeof req.query.district === 'string' ? req.query.district : undefined;
    const page = typeof req.query.page === 'string' ? Number(req.query.page) : 1;
    const pageSize = typeof req.query.pageSize === 'string' ? Number(req.query.pageSize) : 50;

    const data = await listBeneficiaries({
      search,
      stage,
      status,
      district,
      page: Number.isFinite(page) ? page : 1,
      pageSize: Number.isFinite(pageSize) ? pageSize : 50,
    });
    res.json(data);
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to load beneficiaries.';
    res.status(500).json({ error: message });
  }
});

app.get(
  '/api/beneficiaries/:id',
  requireAuth,
  requireOwnBeneficiaryRecord,
  async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: 'Invalid beneficiary ID.' });
      }
      const detail = await getBeneficiaryDetail(id);
      if (!detail) {
        return res.status(404).json({ error: 'Beneficiary not found.' });
      }
      // Donor details are strictly hidden from BENEFICIARY accounts
      if (req.authUser?.role === 'BENEFICIARY') {
        const { donorName: _hiddenDonor, ...beneficiarySafeDetail } = detail;
        return res.json(beneficiarySafeDetail);
      }
      res.json(detail);
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Failed to load beneficiary profile.';
      res.status(500).json({ error: message });
    }
  }
);

app.post(
  '/api/beneficiaries/check-duplicates',
  requireAuth,
  requireRegistryOrAdmin,
  async (req: AuthRequest, res) => {
    try {
      const body = req.body || {};
      const fullName = String(body.fullName ?? '').trim();
      const dateOfBirth = String(body.dateOfBirth ?? '').trim();
      const gender = String(body.gender ?? '').trim();
      const district = String(body.district ?? '').trim();
      const phone = body.phone ? String(body.phone).trim() : '';
      const govtIdType = body.govtIdType ? String(body.govtIdType).trim() : '';
      const govtIdNumber = body.govtIdNumber ? String(body.govtIdNumber).trim() : '';

      if (!fullName || !dateOfBirth || !district) {
        return res.status(400).json({
          error: 'Full name, date of birth, and district are required for duplicate check.',
        });
      }

      const result = await findPotentialDuplicateBeneficiaries({
        fullName,
        phone,
        dateOfBirth,
        gender,
        district,
        govtIdType,
        govtIdNumber,
      });

      if (result.hasDuplicates) {
        const matchSummary = result.matches
          .map(
            (m) =>
              `${m.nirmaanId} (${m.similarityScore}% via [${m.matchingFields.join(', ')}])`
          )
          .join('; ');
        await recordAuditLog({
          actorUid: req.authUser!.uid,
          actorEmail: req.authUser!.email,
          actorRole: req.authUser!.role,
          action: 'DUPLICATE_CHECK_DETECTED',
          targetType: 'duplicate_detection',
          targetId: result.matches.map((m) => m.nirmaanId).join(','),
          details: `Incoming registration ("${fullName}") matched >= ${result.thresholdPct}% against: ${matchSummary}.`,
        });
      }

      res.json(result);
    } catch (error: unknown) {
      const message =
        error instanceof Error ? error.message : 'Failed to evaluate potential duplicates.';
      res.status(500).json({ error: message });
    }
  }
);

app.post(
  '/api/beneficiaries/duplicate-decision',
  requireAuth,
  requireRegistryOrAdmin,
  async (req: AuthRequest, res) => {
    try {
      const body = req.body || {};
      const decision =
        body.decision === 'Existing Record Used' || body.decision === 'Cancelled'
          ? body.decision
          : null;
      if (!decision) {
        return res.status(400).json({ error: 'Invalid duplicate decision.' });
      }

      const incomingName = String(body.incomingName ?? '').trim().slice(0, 100);
      const selectedNirmaanId = body.selectedNirmaanId
        ? String(body.selectedNirmaanId).trim().slice(0, 40)
        : undefined;
      const matches = Array.isArray(body.matches) ? body.matches.slice(0, 3) : [];
      const summary = matches
        .map(
          (m: { nirmaanId?: unknown; similarityScore?: unknown; matchingFields?: unknown }) =>
            `${String(m.nirmaanId || '')} (${Number(m.similarityScore || 0)}% [${Array.isArray(m.matchingFields) ? m.matchingFields.join(', ') : ''}])`
        )
        .join('; ');

      await recordAuditLog({
        actorUid: req.authUser!.uid,
        actorEmail: req.authUser!.email,
        actorRole: req.authUser!.role,
        action:
          decision === 'Existing Record Used'
            ? 'DUPLICATE_EXISTING_SELECTED'
            : 'DUPLICATE_REGISTRATION_CANCELLED',
        targetType: 'duplicate_detection',
        targetId: selectedNirmaanId || matches.map((m: { nirmaanId?: unknown }) => String(m.nirmaanId || '')).join(',') || 'none',
        details: `Decision "${decision}" for incoming registration ("${incomingName}"). Matched records: ${summary || 'N/A'}.`,
      });

      res.json({ ok: true });
    } catch (error: unknown) {
      const message =
        error instanceof Error ? error.message : 'Failed to record duplicate decision.';
      res.status(500).json({ error: message });
    }
  }
);

app.post('/api/beneficiaries', requireAuth, requireRegistryOrAdmin, async (req: AuthRequest, res) => {
  try {
    const body = req.body || {};
    const allPrograms = await listPrograms();
    const programCodes = allPrograms.map((p) => p.code);

    const validation = validateBeneficiaryRegistrationInput(
      {
        fullName: body.fullName,
        dateOfBirth: body.dateOfBirth,
        gender: body.gender,
        guardianName: body.guardianName,
        phone: body.phone,
        email: body.email,
        district: body.district,
        state: body.state,
        educationLevel: body.educationLevel,
        householdIncomeBand: body.householdIncomeBand || 'Below ₹1.5L / yr',
        govtIdType: body.govtIdType,
        govtIdNumber: body.govtIdNumber,
        govtIdProofName: body.govtIdProofName,
        govtIdProofMime: body.govtIdProofMime,
        govtIdProofData: body.govtIdProofData,
        initialProgramCode: body.initialProgramCode,
        cohort: body.cohort,
        centerName: body.centerName,
        enrolledDate: body.enrolledDate || new Date().toISOString().slice(0, 10),
      },
      programCodes
    );

    if (!validation.valid) {
      const firstError =
        Object.values(validation.errors)[0] || 'Invalid beneficiary registration input.';
      return res.status(400).json({
        error: firstError,
        fieldErrors: validation.errors,
      });
    }

    const registrationStatus =
      req.authUser!.role === 'ADMIN' ? 'Approved' : 'Pending Approval';

    const overrideInput = body.duplicateOverride
      ? {
          confirmedNew: Boolean(body.duplicateOverride.confirmedNew),
          reason: body.duplicateOverride.reason
            ? String(body.duplicateOverride.reason).trim().slice(0, 240)
            : undefined,
          acknowledgedCandidateIds: Array.isArray(
            body.duplicateOverride.acknowledgedCandidateIds
          )
            ? body.duplicateOverride.acknowledgedCandidateIds
                .map((id: unknown) => Number(id))
                .filter((id: number) => Number.isInteger(id) && id > 0)
            : [],
        }
      : undefined;

    let evaluatedDuplicates: DuplicateCheckResponse | null = null;

    const { sanitized } = validation;
    const created = await createBeneficiaryWithEnrollment({
      fullName: sanitized.fullName,
      dateOfBirth: sanitized.dateOfBirth,
      gender: sanitized.gender,
      guardianName: sanitized.guardianName || undefined,
      phone: sanitized.phone || undefined,
      email: sanitized.email || undefined,
      district: sanitized.district,
      state: sanitized.state,
      educationLevel: sanitized.educationLevel,
      householdIncomeBand: sanitized.householdIncomeBand,
      govtIdType: sanitized.govtIdType || undefined,
      govtIdNumber: sanitized.govtIdNumber || undefined,
      govtIdProofName: sanitized.govtIdProofName || undefined,
      govtIdProofMime: sanitized.govtIdProofMime || undefined,
      govtIdProofData: sanitized.govtIdProofData || undefined,
      initialProgramCode: sanitized.initialProgramCode,
      cohort: sanitized.cohort,
      centerName: sanitized.centerName,
      enrolledDate: sanitized.enrolledDate,
      registrationStatus,
      createdByUid: req.authUser?.uid,
      recordedBy: req.authUser?.name || req.authUser?.email || 'Coordinator',
      duplicateOverride: overrideInput,
      onDuplicateEvaluated: (dup) => {
        evaluatedDuplicates = dup;
      },
    });

    await recordAuditLog({
      actorUid: req.authUser!.uid,
      actorEmail: req.authUser!.email,
      actorRole: req.authUser!.role,
      action: 'REGISTER_BENEFICIARY',
      targetType: 'beneficiary',
      targetId: String(created.id),
      details: `Registered ${created.nirmaanId} (${created.fullName}) into ${sanitized.initialProgramCode} [${registrationStatus}].`,
    });

    if (evaluatedDuplicates && (evaluatedDuplicates as DuplicateCheckResponse).hasDuplicates) {
      const dupMatches = (evaluatedDuplicates as DuplicateCheckResponse).matches;
      const summary = dupMatches
        .map(
          (m) =>
            `${m.nirmaanId} (${m.similarityScore}% [${m.matchingFields.join(', ')}])`
        )
        .join('; ');
      await recordAuditLog({
        actorUid: req.authUser!.uid,
        actorEmail: req.authUser!.email,
        actorRole: req.authUser!.role,
        action: 'DUPLICATE_OVERRIDE_CONFIRMED',
        targetType: 'beneficiary',
        targetId: String(created.id),
        details: `Decision "Confirmed as New" for ${created.nirmaanId} despite >= 80% match with: ${summary}.${
          overrideInput?.reason ? ` Reason: "${overrideInput.reason}".` : ''
        }`,
      });
    }

    res.status(201).json(created);
  } catch (error: unknown) {
    if (error instanceof DuplicateConflictError) {
      const summary = error.duplicateResult.matches
        .map(
          (m) =>
            `${m.nirmaanId} (${m.similarityScore}% [${m.matchingFields.join(', ')}])`
        )
        .join('; ');
      await recordAuditLog({
        actorUid: req.authUser!.uid,
        actorEmail: req.authUser!.email,
        actorRole: req.authUser!.role,
        action: 'DUPLICATE_DETECTED_CONCURRENT',
        targetType: 'duplicate_detection',
        targetId: error.duplicateResult.matches.map((m) => m.nirmaanId).join(','),
        details: `Registration paused by server-side duplicate check (>= ${error.duplicateResult.thresholdPct}%): ${summary}.`,
      });
      return res.status(409).json({
        error: error.message,
        code: 'POTENTIAL_DUPLICATE_DETECTED',
        duplicateCheck: error.duplicateResult,
      });
    }
    const message = error instanceof Error ? error.message : 'Failed to create beneficiary.';
    const status = message.includes('already exists') ? 400 : 500;
    res.status(status).json({ error: message });
  }
});

app.patch('/api/beneficiaries/:id', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  try {
    const beneficiaryId = Number(req.params.id);
    if (!Number.isInteger(beneficiaryId) || beneficiaryId <= 0) {
      return res.status(400).json({ error: 'Invalid beneficiary ID.' });
    }
    const body = req.body || {};
    if (body.email !== undefined && body.email !== null && String(body.email).trim() !== '') {
      if (!isValidEmail(String(body.email))) {
        return res.status(400).json({
          error: 'Enter a valid email address (e.g. student@gmail.com).',
        });
      }
    }

    let parsedDonor: string | null | undefined = undefined;
    if (body.donorName !== undefined) {
      const donorValidation = validateOptionalDonorName(body.donorName);
      if (!donorValidation.valid) {
        return res.status(400).json({ error: donorValidation.error });
      }
      parsedDonor = donorValidation.value;
    }

    const updated = await updateBeneficiaryProfile(beneficiaryId, {
      fullName: body.fullName ? String(body.fullName) : undefined,
      dateOfBirth: body.dateOfBirth ? String(body.dateOfBirth) : undefined,
      gender: body.gender ? String(body.gender) : undefined,
      guardianName:
        body.guardianName !== undefined ? (body.guardianName ? String(body.guardianName) : null) : undefined,
      phone: body.phone !== undefined ? (body.phone ? String(body.phone) : null) : undefined,
      email: body.email !== undefined ? (body.email ? String(body.email) : null) : undefined,
      district: body.district ? String(body.district) : undefined,
      state: body.state ? String(body.state) : undefined,
      educationLevel: body.educationLevel ? String(body.educationLevel) : undefined,
      householdIncomeBand: body.householdIncomeBand ? String(body.householdIncomeBand) : undefined,
      donorName: parsedDonor,
      status: body.status ? String(body.status) : undefined,
      registrationStatus: body.registrationStatus ? String(body.registrationStatus) : undefined,
      recordedBy: req.authUser!.name || req.authUser!.email,
    });

    await recordAuditLog({
      actorUid: req.authUser!.uid,
      actorEmail: req.authUser!.email,
      actorRole: req.authUser!.role,
      action: 'UPDATE_BENEFICIARY',
      targetType: 'beneficiary',
      targetId: String(beneficiaryId),
      details: `Updated beneficiary profile ${updated.nirmaanId} (${updated.fullName}).`,
    });

    res.json(updated);
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to update beneficiary.';
    const status = message.includes('already exists') ? 400 : 500;
    res.status(status).json({ error: message });
  }
});

app.post('/api/beneficiaries/:id/approve', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  try {
    const beneficiaryId = Number(req.params.id);
    if (!Number.isInteger(beneficiaryId) || beneficiaryId <= 0) {
      return res.status(400).json({ error: 'Invalid beneficiary ID.' });
    }
    const donorValidation = validateOptionalDonorName(req.body?.donorName);
    if (!donorValidation.valid) {
      return res.status(400).json({ error: donorValidation.error });
    }

    const updated = await approveBeneficiaryRegistration(
      beneficiaryId,
      req.authUser!.name || req.authUser!.email,
      donorValidation.value
    );

    await recordAuditLog({
      actorUid: req.authUser!.uid,
      actorEmail: req.authUser!.email,
      actorRole: req.authUser!.role,
      action: 'APPROVE_BENEFICIARY_REGISTRATION',
      targetType: 'beneficiary',
      targetId: String(beneficiaryId),
      details: `Approved registration for ${updated.nirmaanId} (${updated.fullName})${
        updated.donorName ? ` with Donor "${updated.donorName}"` : ''
      }.`,
    });

    res.json(updated);
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to approve registration.';
    res.status(500).json({ error: message });
  }
});

app.post('/api/beneficiaries/:id/reject', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  try {
    const beneficiaryId = Number(req.params.id);
    if (!Number.isInteger(beneficiaryId) || beneficiaryId <= 0) {
      return res.status(400).json({ error: 'Invalid beneficiary ID.' });
    }
    const reason =
      typeof req.body?.reason === 'string' ? req.body.reason.trim().slice(0, 240) : '';

    const updated = await rejectBeneficiaryRegistration(
      beneficiaryId,
      req.authUser!.name || req.authUser!.email,
      reason || null
    );

    await recordAuditLog({
      actorUid: req.authUser!.uid,
      actorEmail: req.authUser!.email,
      actorRole: req.authUser!.role,
      action: 'REJECT_BENEFICIARY_REGISTRATION',
      targetType: 'beneficiary',
      targetId: String(beneficiaryId),
      details: `Rejected registration for ${updated.nirmaanId} (${updated.fullName})${
        reason ? `. Reason: "${reason}"` : ''
      }.`,
    });

    res.json(updated);
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to reject registration.';
    const status = message.includes('already rejected') || message.includes('not found') ? 400 : 500;
    res.status(status).json({ error: message });
  }
});

app.post('/api/beneficiaries/:id/enrollments', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  try {
    const beneficiaryId = Number(req.params.id);
    if (!Number.isInteger(beneficiaryId) || beneficiaryId <= 0) {
      return res.status(400).json({ error: 'Invalid beneficiary ID.' });
    }
    const body = req.body;
    if (!body?.programId || !body?.cohort || !body?.centerName || !body?.enrollmentStatus) {
      return res.status(400).json({ error: 'Missing required enrollment fields.' });
    }

    const created = await addEnrollmentAndEvaluate({
      beneficiaryId,
      programId: Number(body.programId),
      cohort: String(body.cohort),
      centerName: String(body.centerName),
      enrolledDate: String(body.enrolledDate || new Date().toISOString().slice(0, 10)),
      exitDate: body.exitDate ? String(body.exitDate) : null,
      enrollmentStatus: String(body.enrollmentStatus),
      attendancePct:
        body.attendancePct !== undefined ? Number(body.attendancePct) : 90,
      assessmentScore:
        body.assessmentScore !== undefined && body.assessmentScore !== ''
          ? Number(body.assessmentScore)
          : null,
      outcomeSummary: body.outcomeSummary ? String(body.outcomeSummary) : undefined,
      recordedBy: req.authUser?.name || req.authUser?.email || 'Admin',
    });

    await recordAuditLog({
      actorUid: req.authUser!.uid,
      actorEmail: req.authUser!.email,
      actorRole: req.authUser!.role,
      action: 'CREATE_ENROLLMENT',
      targetType: 'enrollment',
      targetId: String(created.id),
      details: `Enrolled beneficiary #${beneficiaryId} into program #${String(body.programId)} (${String(body.cohort)}).`,
    });

    res.status(201).json(created);
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to add enrollment.';
    res.status(500).json({ error: message });
  }
});

app.patch('/api/enrollments/:id', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  try {
    const enrollmentId = Number(req.params.id);
    if (!Number.isInteger(enrollmentId) || enrollmentId <= 0) {
      return res.status(400).json({ error: 'Invalid enrollment ID.' });
    }
    const body = req.body;
    if (!body?.enrollmentStatus) {
      return res.status(400).json({ error: 'enrollmentStatus is required.' });
    }

    const updated = await updateEnrollmentStatus(enrollmentId, {
      enrollmentStatus: String(body.enrollmentStatus),
      exitDate: body.exitDate !== undefined ? (body.exitDate ? String(body.exitDate) : null) : undefined,
      assessmentScore:
        body.assessmentScore !== undefined && body.assessmentScore !== ''
          ? Number(body.assessmentScore)
          : undefined,
      attendancePct:
        body.attendancePct !== undefined && body.attendancePct !== ''
          ? Number(body.attendancePct)
          : undefined,
      outcomeSummary:
        body.outcomeSummary !== undefined ? String(body.outcomeSummary) : undefined,
      recordedBy: req.authUser?.name || req.authUser?.email || 'Admin',
    });

    await recordAuditLog({
      actorUid: req.authUser!.uid,
      actorEmail: req.authUser!.email,
      actorRole: req.authUser!.role,
      action: 'UPDATE_ENROLLMENT',
      targetType: 'enrollment',
      targetId: String(enrollmentId),
      details: `Updated enrollment #${enrollmentId} status to ${String(body.enrollmentStatus)}.`,
    });

    res.json(updated);
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to update enrollment.';
    res.status(500).json({ error: message });
  }
});

app.post('/api/beneficiaries/:id/events', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  try {
    const beneficiaryId = Number(req.params.id);
    if (!Number.isInteger(beneficiaryId) || beneficiaryId <= 0) {
      return res.status(400).json({ error: 'Invalid beneficiary ID.' });
    }
    const body = req.body;
    if (!body?.title || !body?.eventType) {
      return res.status(400).json({ error: 'Event title and type are required.' });
    }

    const created = await logBeneficiaryEvent({
      beneficiaryId,
      programId: body.programId ? Number(body.programId) : null,
      eventType: String(body.eventType),
      title: String(body.title),
      notes: body.notes ? String(body.notes) : undefined,
      eventDate: String(body.eventDate || new Date().toISOString().slice(0, 10)),
      recordedBy: req.authUser?.name || req.authUser?.email || 'Admin',
    });

    res.status(201).json(created);
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to record event.';
    res.status(500).json({ error: message });
  }
});

app.get('/api/transitions', requireAuth, requireRegistryOrAdmin, async (req, res) => {
  try {
    const status = typeof req.query.status === 'string' ? req.query.status : undefined;
    const page = typeof req.query.page === 'string' ? Number(req.query.page) : 1;
    const pageSize = typeof req.query.pageSize === 'string' ? Number(req.query.pageSize) : 50;
    const data = await listTransitions({
      statusFilter: status,
      page: Number.isFinite(page) ? page : 1,
      pageSize: Number.isFinite(pageSize) ? pageSize : 50,
    });
    res.json(data);
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to load transitions.';
    res.status(500).json({ error: message });
  }
});

app.post('/api/transitions/evaluate', requireAuth, requireAdmin, async (_req, res) => {
  try {
    const result = await runOrganizationWideEligibilityScan();
    res.json(result);
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to evaluate eligibility.';
    res.status(500).json({ error: message });
  }
});

app.post('/api/transitions/:id/action', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  try {
    const transitionId = Number(req.params.id);
    if (!Number.isInteger(transitionId) || transitionId <= 0) {
      return res.status(400).json({ error: 'Invalid transition ID.' });
    }
    const action = req.body?.action;
    if (action !== 'refer' && action !== 'enroll' && action !== 'dismiss') {
      return res.status(400).json({ error: 'Invalid transition action.' });
    }

    const updated = await processTransitionAction(transitionId, action, {
      cohort: req.body?.cohort ? String(req.body.cohort) : undefined,
      centerName: req.body?.centerName ? String(req.body.centerName) : undefined,
      notes: req.body?.notes ? String(req.body.notes) : undefined,
      reviewerUid: req.authUser?.uid,
      reviewerName: req.authUser?.name || req.authUser?.email || 'Admin',
    });

    await recordAuditLog({
      actorUid: req.authUser!.uid,
      actorEmail: req.authUser!.email,
      actorRole: req.authUser!.role,
      action: `TRANSITION_${action.toUpperCase()}`,
      targetType: 'transition',
      targetId: String(transitionId),
      details: `Processed transition #${transitionId} with action "${action}" for beneficiary #${updated.beneficiaryId}.`,
    });

    res.json(updated);
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to process transition.';
    res.status(500).json({ error: message });
  }
});

app.get('/api/reports/summary', requireAuth, requireAdmin, async (req, res) => {
  try {
    const state = typeof req.query.state === 'string' ? req.query.state : undefined;
    const district = typeof req.query.district === 'string' ? req.query.district : undefined;
    const stage = typeof req.query.stage === 'string' ? req.query.stage : undefined;
    const status = typeof req.query.status === 'string' ? req.query.status : undefined;
    const dateFrom = typeof req.query.dateFrom === 'string' ? req.query.dateFrom : undefined;
    const dateTo = typeof req.query.dateTo === 'string' ? req.query.dateTo : undefined;
    const data = await getReportingSummary({ state, district, stage, status, dateFrom, dateTo });
    res.json(data);
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to build report summary.';
    res.status(500).json({ error: message });
  }
});

function sanitizeCsvCell(value: string | number): string {
  const str = String(value);
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${safe.replace(/"/g, '""')}"`;
}

app.get('/api/reports/export.csv', requireAuth, requireAdmin, async (req, res) => {
  try {
    const state = typeof req.query.state === 'string' ? req.query.state : undefined;
    const district = typeof req.query.district === 'string' ? req.query.district : undefined;
    const stage = typeof req.query.stage === 'string' ? req.query.stage : undefined;
    const status = typeof req.query.status === 'string' ? req.query.status : undefined;
    const dateFrom = typeof req.query.dateFrom === 'string' ? req.query.dateFrom : undefined;
    const dateTo = typeof req.query.dateTo === 'string' ? req.query.dateTo : undefined;

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="nirmaan-lifecycle-report-${new Date().toISOString().slice(0, 10)}.csv"`
    );

    const header = [
      'Nirmaan ID',
      'Full Name',
      'Age',
      'Gender',
      'District',
      'State',
      'Education Level',
      'Current Stage',
      'Status',
      'Program Journey',
    ].join(',');
    res.write(header + '\n');

    const BATCH_SIZE = 1000;
    let offset = 0;
    while (true) {
      const batch = await exportBeneficiariesBatch(
        { state, district, stage, status, dateFrom, dateTo },
        offset,
        BATCH_SIZE
      );
      if (batch.length === 0) break;

      const chunk = batch
        .map((b) =>
          [
            sanitizeCsvCell(b.nirmaanId),
            sanitizeCsvCell(b.fullName),
            b.age,
            sanitizeCsvCell(b.gender),
            sanitizeCsvCell(b.district),
            sanitizeCsvCell(b.state),
            sanitizeCsvCell(b.educationLevel),
            sanitizeCsvCell(b.currentStage),
            sanitizeCsvCell(b.status),
            sanitizeCsvCell(b.journey),
          ].join(',')
        )
        .join('\n');
      res.write(chunk + '\n');

      if (batch.length < BATCH_SIZE) break;
      offset += BATCH_SIZE;
    }

    res.end();
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to export CSV.';
    if (!res.headersSent) {
      res.status(500).json({ error: message });
    } else {
      res.end();
    }
  }
});

// Beneficiary Self-Service Endpoints (strictly scoped to authenticated user's linked beneficiaryId)
function resolveScopedBeneficiaryId(req: AuthRequest): number | null {
  if (req.authUser!.role === 'ADMIN' && typeof req.query.beneficiaryId === 'string') {
    const previewId = Number(req.query.beneficiaryId);
    if (Number.isInteger(previewId) && previewId > 0) {
      return previewId;
    }
  }
  return req.authUser!.beneficiaryId;
}

app.get('/api/beneficiary/me', requireAuth, requireBeneficiary, async (req: AuthRequest, res) => {
  try {
    const scopedId = resolveScopedBeneficiaryId(req);
    if (!scopedId) {
      return res.json({
        linked: false,
        profile: null,
        enrollments: [],
        programs: [],
        events: [],
      });
    }
    const data = await getBeneficiarySelfService(scopedId);
    if (!data) {
      return res.json({
        linked: false,
        profile: null,
        enrollments: [],
        programs: [],
        events: [],
      });
    }
    res.json({ linked: true, ...data });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to load beneficiary portal.';
    res.status(500).json({ error: message });
  }
});

app.get('/api/beneficiary/me/enrollments', requireAuth, requireBeneficiary, async (req: AuthRequest, res) => {
  try {
    const scopedId = resolveScopedBeneficiaryId(req);
    if (!scopedId) {
      return res.json([]);
    }
    const data = await getBeneficiarySelfService(scopedId);
    res.json(data?.enrollments || []);
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to load enrollments.';
    res.status(500).json({ error: message });
  }
});

app.get('/api/beneficiary/me/programs', requireAuth, requireBeneficiary, async (req: AuthRequest, res) => {
  try {
    const scopedId = resolveScopedBeneficiaryId(req);
    if (!scopedId) {
      return res.json([]);
    }
    const data = await getBeneficiarySelfService(scopedId);
    res.json(data?.programs || []);
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to load enrolled programs.';
    res.status(500).json({ error: message });
  }
});

app.get('/api/beneficiary/me/events', requireAuth, requireBeneficiary, async (req: AuthRequest, res) => {
  try {
    const scopedId = resolveScopedBeneficiaryId(req);
    if (!scopedId) {
      return res.json([]);
    }
    const data = await getBeneficiarySelfService(scopedId);
    res.json(data?.events || []);
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to load program history.';
    res.status(500).json({ error: message });
  }
});

// Admin User, Role & Beneficiary Account Linking Endpoints
app.get('/api/admin/users', requireAuth, requireAdmin, async (_req, res) => {
  try {
    const data = await listUsersWithAssociations();
    res.json(data);
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to load users.';
    res.status(500).json({ error: message });
  }
});

app.patch('/api/admin/users/:uid/role', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  try {
    const targetUid = req.params.uid;
    const role = req.body?.role as AppRole | undefined;
    const accountStatus = req.body?.accountStatus as AccountStatus | undefined;

    if (!role || !VALID_ROLES.includes(role)) {
      return res.status(400).json({
        error: `Invalid role. Must be one of: ${VALID_ROLES.join(', ')}.`,
      });
    }
    if (accountStatus && !VALID_ACCOUNT_STATUSES.includes(accountStatus)) {
      return res.status(400).json({
        error: `Invalid accountStatus. Must be one of: ${VALID_ACCOUNT_STATUSES.join(', ')}.`,
      });
    }

    const updated = await updateUserRoleAndStatus(targetUid, {
      role,
      accountStatus,
      actorUid: req.authUser!.uid,
      actorEmail: req.authUser!.email,
      actorRole: req.authUser!.role,
    });
    res.json(updated);
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to update user role.';
    res.status(400).json({ error: message });
  }
});

app.patch('/api/admin/beneficiaries/:id/link-user', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  try {
    const beneficiaryId = Number(req.params.id);
    if (!Number.isInteger(beneficiaryId) || beneficiaryId <= 0) {
      return res.status(400).json({ error: 'Invalid beneficiary ID.' });
    }
    const targetUid =
      req.body?.uid === null || req.body?.uid === '' ? null : String(req.body?.uid || '');

    if (targetUid === '') {
      return res.status(400).json({ error: 'Provide a Firebase user uid or null to unlink.' });
    }

    const updated = await linkBeneficiaryToUser(beneficiaryId, targetUid, {
      uid: req.authUser!.uid,
      email: req.authUser!.email,
      name: req.authUser!.name,
      role: req.authUser!.role,
    });
    res.json(updated);
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to link beneficiary account.';
    res.status(400).json({ error: message });
  }
});

app.get('/api/admin/audit-logs', requireAuth, requireAdmin, async (req, res) => {
  try {
    const limit = typeof req.query.limit === 'string' ? Number(req.query.limit) : 50;
    const logs = await listAuditLogs(Number.isFinite(limit) ? limit : 50);
    res.json(logs);
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to load audit logs.';
    res.status(500).json({ error: message });
  }
});

app.get('/api/admin/admins', requireAuth, requireAdmin, async (_req, res) => {
  try {
    const grants = await listAdminGrants();
    res.json(grants);
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to load admin grants.';
    res.status(500).json({ error: message });
  }
});

app.post('/api/admin/admins', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  try {
    const body = req.body || {};
    const validation = validateAdminGrantInput({
      fullName: body.fullName,
      email: body.email,
      designation: body.designation,
    });

    if (!validation.valid) {
      const firstError =
        Object.values(validation.errors)[0] || 'Invalid administrator details.';
      return res.status(400).json({
        error: firstError,
        fieldErrors: validation.errors,
      });
    }

    const created = await grantAdminAccess(validation.sanitized, {
      uid: req.authUser!.uid,
      email: req.authUser!.email,
      role: req.authUser!.role,
    });

    res.status(201).json(created);
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to grant admin access.';
    const status = message.includes('already') ? 400 : 500;
    res.status(status).json({ error: message });
  }
});

app.patch('/api/admin/admins/:id/revoke', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  try {
    const grantId = Number(req.params.id);
    if (!Number.isInteger(grantId) || grantId <= 0) {
      return res.status(400).json({ error: 'Invalid admin grant ID.' });
    }

    const updated = await revokeAdminAccess(grantId, {
      uid: req.authUser!.uid,
      email: req.authUser!.email,
      role: req.authUser!.role,
    });
    res.json(updated);
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to revoke admin access.';
    res.status(400).json({ error: message });
  }
});

app.get('/api/admin/registry', requireAuth, requireAdmin, async (_req, res) => {
  try {
    const members = await listRegistryUsers();
    res.json(members);
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to load registry members.';
    res.status(500).json({ error: message });
  }
});

app.post('/api/admin/registry', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  try {
    const body = req.body || {};
    const validation = validateRegistryInput({
      fullName: body.fullName,
      email: body.email,
      phone: body.phone,
      district: body.district,
      state: body.state,
      centerName: body.centerName,
      designation: body.designation,
    });

    if (!validation.valid) {
      const firstError =
        Object.values(validation.errors)[0] || 'Invalid registry member details.';
      return res.status(400).json({
        error: firstError,
        fieldErrors: validation.errors,
      });
    }

    const created = await createRegistryUser(validation.sanitized, {
      uid: req.authUser!.uid,
      email: req.authUser!.email,
      role: req.authUser!.role,
    });

    res.status(201).json(created);
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to add registry member.';
    const status = message.includes('already') ? 400 : 500;
    res.status(status).json({ error: message });
  }
});

app.patch('/api/admin/registry/:id', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  try {
    const registryId = Number(req.params.id);
    if (!Number.isInteger(registryId) || registryId <= 0) {
      return res.status(400).json({ error: 'Invalid registry ID.' });
    }
    const status = req.body?.status as AccountStatus | undefined;
    if (!status || !VALID_ACCOUNT_STATUSES.includes(status)) {
      return res.status(400).json({
        error: `Invalid status. Must be one of: ${VALID_ACCOUNT_STATUSES.join(', ')}.`,
      });
    }

    const updated = await updateRegistryUserStatus(registryId, status, {
      uid: req.authUser!.uid,
      email: req.authUser!.email,
      role: req.authUser!.role,
    });
    res.json(updated);
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to update registry status.';
    res.status(400).json({ error: message });
  }
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Nirmaan One Platform running on http://localhost:${PORT}`);
  });
}

startServer();
