import crypto from 'node:crypto';
import { eq, ilike, inArray, or, sql } from 'drizzle-orm';
import { db } from './index.ts';
import { beneficiaries, enrollments, programs } from './schema.ts';
import {
  DEFAULT_DUPLICATE_CONFIG,
  normalizeAadharDigits,
  normalizeDateOfBirth,
  normalizeMobileNumber,
  normalizeName,
  scoreDuplicateCandidate,
  type DuplicateCandidateMatch,
  type DuplicateCheckResponse,
  type DuplicateDetectionConfig,
} from '../lib/duplicateDetection.ts';

type DbExecutor = Pick<typeof db, 'select'>;

function getHashSecret(): string {
  return (
    process.env.DUPLICATE_HASH_SECRET ||
    process.env.SQL_PASSWORD ||
    'nirmaan-dpdp-aadhar-hmac-v1'
  );
}

/**
 * Generates an irreversible keyed SHA-256 digest for Aadhaar numbers so exact
 * duplicate detection works across registrations without ever exposing raw digits.
 */
export function hashGovtIdIdentifier(
  govtIdType?: string | null,
  govtIdNumber?: string | null
): string | null {
  const digits = normalizeAadharDigits(govtIdType, govtIdNumber);
  if (!digits) return null;
  return crypto
    .createHmac('sha256', getHashSecret())
    .update(digits)
    .digest('hex');
}

/**
 * Computes a signed 32-bit advisory lock key for PostgreSQL concurrency control
 * during final beneficiary registration.
 */
export function computeRegistrationLockKey(input: {
  fullName: string;
  phone?: string | null;
  dateOfBirth: string;
  govtIdType?: string | null;
  govtIdNumber?: string | null;
}): number {
  const aadharHash = hashGovtIdIdentifier(input.govtIdType, input.govtIdNumber) || '';
  const phone = normalizeMobileNumber(input.phone);
  const dob = normalizeDateOfBirth(input.dateOfBirth);
  const name = normalizeName(input.fullName);
  const seed = aadharHash
    ? `aadhar:${aadharHash}`
    : phone
    ? `phone:${phone}`
    : `identity:${name}|${dob}`;
  const digest = crypto.createHash('sha256').update(seed).digest();
  return digest.readInt32BE(0);
}

export function getDuplicateDetectionConfig(
  override?: Partial<DuplicateDetectionConfig>
): DuplicateDetectionConfig {
  const envThreshold = Number(process.env.DUPLICATE_SIMILARITY_THRESHOLD);
  const thresholdPct =
    override?.thresholdPct ??
    (Number.isFinite(envThreshold) && envThreshold >= 50 && envThreshold <= 100
      ? envThreshold
      : DEFAULT_DUPLICATE_CONFIG.thresholdPct);

  let weights = DEFAULT_DUPLICATE_CONFIG.weights;
  if (process.env.DUPLICATE_WEIGHTS) {
    try {
      const parsed = JSON.parse(process.env.DUPLICATE_WEIGHTS);
      weights = { ...DEFAULT_DUPLICATE_CONFIG.weights, ...parsed };
    } catch {
      // Ignore malformed env override and retain defaults
    }
  }
  if (override?.weights) {
    weights = { ...weights, ...override.weights };
  }

  return { thresholdPct, weights };
}

export interface DuplicateQueryInput {
  fullName: string;
  phone?: string | null;
  dateOfBirth: string;
  gender: string;
  district: string;
  govtIdType?: string | null;
  govtIdNumber?: string | null;
}

/**
 * Queries indexed candidate records in PostgreSQL (never loading full tables
 * or proof blobs into memory) and scores them using the weighted similarity engine.
 */
export async function findPotentialDuplicateBeneficiaries(
  incoming: DuplicateQueryInput,
  executor: DbExecutor = db,
  configOverride?: Partial<DuplicateDetectionConfig>
): Promise<DuplicateCheckResponse> {
  const config = getDuplicateDetectionConfig(configOverride);

  const normName = normalizeName(incoming.fullName);
  const normPhone = normalizeMobileNumber(incoming.phone);
  const normDob = normalizeDateOfBirth(incoming.dateOfBirth);
  const aadharHash = hashGovtIdIdentifier(incoming.govtIdType, incoming.govtIdNumber);

  const nameTokens = normName
    .split(' ')
    .filter((tok) => tok.length >= 2)
    .slice(0, 3);

  const candidateConditions = [];

  if (normPhone) {
    candidateConditions.push(eq(beneficiaries.normalizedPhone, normPhone));
    if (normPhone.length >= 6) {
      candidateConditions.push(ilike(beneficiaries.phone, `%${normPhone.slice(-8)}%`));
    }
  }

  if (normDob) {
    candidateConditions.push(eq(beneficiaries.dateOfBirth, normDob));
  }

  if (aadharHash) {
    candidateConditions.push(eq(beneficiaries.govtIdNumberHash, aadharHash));
  }

  for (const tok of nameTokens) {
    candidateConditions.push(ilike(beneficiaries.normalizedName, `%${tok}%`));
    candidateConditions.push(ilike(beneficiaries.fullName, `%${tok}%`));
  }

  const incomingPreview = {
    fullName: incoming.fullName.trim(),
    phone: incoming.phone?.trim() || '',
    dateOfBirth: normDob,
    gender: incoming.gender.trim(),
    district: incoming.district.trim(),
    hasAadhar: Boolean(aadharHash),
  };

  if (candidateConditions.length === 0) {
    return {
      hasDuplicates: false,
      thresholdPct: config.thresholdPct,
      incomingPreview,
      matches: [],
    };
  }

  // Prioritize strong identifier hits (phone / DOB / Aadhaar) within a bounded 300-row slice
  const candidates = await executor
    .select({
      id: beneficiaries.id,
      nirmaanId: beneficiaries.nirmaanId,
      fullName: beneficiaries.fullName,
      phone: beneficiaries.phone,
      dateOfBirth: beneficiaries.dateOfBirth,
      gender: beneficiaries.gender,
      district: beneficiaries.district,
      state: beneficiaries.state,
      currentStage: beneficiaries.currentStage,
      status: beneficiaries.status,
      registrationStatus: beneficiaries.registrationStatus,
      govtIdType: beneficiaries.govtIdType,
      govtIdNumberHash: beneficiaries.govtIdNumberHash,
    })
    .from(beneficiaries)
    .where(or(...candidateConditions))
    .orderBy(
      sql`case
        when ${aadharHash ? eq(beneficiaries.govtIdNumberHash, aadharHash) : sql`false`} then 0
        when ${normPhone ? eq(beneficiaries.normalizedPhone, normPhone) : sql`false`} then 1
        when ${normDob ? eq(beneficiaries.dateOfBirth, normDob) : sql`false`} then 2
        else 3
      end`,
      beneficiaries.id
    )
    .limit(300);

  if (candidates.length === 0) {
    return {
      hasDuplicates: false,
      thresholdPct: config.thresholdPct,
      incomingPreview,
      matches: [],
    };
  }

  const candidateIds = candidates.map((c) => c.id);
  const enrollmentRows = await executor
    .select({
      beneficiaryId: enrollments.beneficiaryId,
      programName: programs.name,
    })
    .from(enrollments)
    .innerJoin(programs, eq(enrollments.programId, programs.id))
    .where(inArray(enrollments.beneficiaryId, candidateIds));

  const programsByBeneficiary = new Map<number, string[]>();
  for (const row of enrollmentRows) {
    const existingList = programsByBeneficiary.get(row.beneficiaryId) || [];
    if (!existingList.includes(row.programName)) {
      existingList.push(row.programName);
    }
    programsByBeneficiary.set(row.beneficiaryId, existingList);
  }

  const scored: DuplicateCandidateMatch[] = [];
  for (const cand of candidates) {
    const { severity, result } = scoreDuplicateCandidate(
      {
        fullName: incoming.fullName,
        phone: incoming.phone,
        dateOfBirth: normDob,
        gender: incoming.gender,
        district: incoming.district,
        aadharHash,
      },
      {
        ...cand,
        enrolledPrograms:
          programsByBeneficiary.get(cand.id) ||
          (cand.currentStage ? [cand.currentStage] : []),
      },
      config
    );

    if (severity !== 'below_threshold') {
      scored.push(result);
    }
  }

  scored.sort((a, b) => b.similarityScore - a.similarityScore);
  const topThree = scored.slice(0, 3);

  return {
    hasDuplicates: topThree.length > 0,
    thresholdPct: config.thresholdPct,
    incomingPreview,
    matches: topThree,
  };
}
