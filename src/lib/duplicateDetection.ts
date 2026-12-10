import { normalizeDistrictName } from './indiaDistrictNormalize.ts';

export interface SimilarityWeights {
  fullName: number;
  phone: number;
  dateOfBirth: number;
  gender: number;
  district: number;
  aadhar: number;
}

export interface DuplicateDetectionConfig {
  thresholdPct: number;
  weights: SimilarityWeights;
}

export const DEFAULT_DUPLICATE_CONFIG: DuplicateDetectionConfig = {
  thresholdPct: 80,
  weights: {
    fullName: 25,
    phone: 25,
    dateOfBirth: 20,
    gender: 10,
    district: 10,
    aadhar: 10,
  },
};

export type DuplicateFieldKey =
  | 'fullName'
  | 'phone'
  | 'dateOfBirth'
  | 'gender'
  | 'district'
  | 'aadhar';

export interface FieldComparisonResult {
  field: DuplicateFieldKey;
  label: string;
  weight: number;
  applicable: boolean;
  matched: boolean;
  similarity: number;
  incomingDisplay: string;
  existingDisplay: string;
}

export type MatchSeverityTier = 'exact' | 'high' | 'potential';

export interface DuplicateCandidateMatch {
  beneficiaryId: number;
  nirmaanId: string;
  fullName: string;
  maskedPhone: string;
  dateOfBirth: string;
  gender: string;
  district: string;
  state: string;
  currentStage: string;
  status: string;
  registrationStatus: string;
  enrolledPrograms: string[];
  similarityScore: number;
  severity: MatchSeverityTier;
  matchingFields: string[];
  nonMatchingFields: string[];
  fieldComparisons: FieldComparisonResult[];
}

export interface DuplicateCheckResponse {
  hasDuplicates: boolean;
  thresholdPct: number;
  incomingPreview: {
    fullName: string;
    phone: string;
    dateOfBirth: string;
    gender: string;
    district: string;
    hasAadhar: boolean;
  };
  matches: DuplicateCandidateMatch[];
}

export function normalizeName(name?: string | null): string {
  return String(name ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function normalizeMobileNumber(phone?: string | null): string {
  const digits = String(phone ?? '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length === 12 && digits.startsWith('91')) {
    return digits.slice(2);
  }
  if (digits.length === 11 && digits.startsWith('0')) {
    return digits.slice(1);
  }
  return digits;
}

export function maskMobileNumber(phone?: string | null): string {
  const digits = normalizeMobileNumber(phone);
  if (!digits) return 'Not on file';
  if (digits.length <= 4) return '****';
  return `${'*'.repeat(Math.max(4, digits.length - 4))}${digits.slice(-4)}`;
}

export function normalizeDateOfBirth(dob?: string | null): string {
  const trimmed = String(dob ?? '').trim();
  const match = /^(\d{4}-\d{2}-\d{2})/.exec(trimmed);
  return match ? match[1] : trimmed;
}

export function normalizeGender(gender?: string | null): string {
  return String(gender ?? '').trim().toLowerCase();
}

export function normalizeDistrictValue(district?: string | null): string {
  return normalizeDistrictName(String(district ?? '').trim());
}

export function normalizeAadharDigits(
  govtIdType?: string | null,
  govtIdNumber?: string | null
): string {
  if (String(govtIdType ?? '').trim().toLowerCase() !== 'aadhar') return '';
  const digits = String(govtIdNumber ?? '').replace(/\s+/g, '');
  return /^\d{12}$/.test(digits) ? digits : '';
}

export function calculateJaroWinklerSimilarity(aRaw: string, bRaw: string): number {
  const a = aRaw;
  const b = bRaw;
  if (!a || !b) return 0;
  if (a === b) return 1;

  const maxDist = Math.max(0, Math.floor(Math.max(a.length, b.length) / 2) - 1);
  const aMatches = new Array<boolean>(a.length).fill(false);
  const bMatches = new Array<boolean>(b.length).fill(false);

  let matches = 0;
  for (let i = 0; i < a.length; i++) {
    const start = Math.max(0, i - maxDist);
    const end = Math.min(i + maxDist + 1, b.length);
    for (let j = start; j < end; j++) {
      if (bMatches[j] || a[i] !== b[j]) continue;
      aMatches[i] = true;
      bMatches[j] = true;
      matches++;
      break;
    }
  }

  if (matches === 0) return 0;

  let t = 0;
  let k = 0;
  for (let i = 0; i < a.length; i++) {
    if (!aMatches[i]) continue;
    while (!bMatches[k]) k++;
    if (a[i] !== b[k]) t++;
    k++;
  }

  const transpositions = t / 2;
  const jaro =
    (matches / a.length + matches / b.length + (matches - transpositions) / matches) / 3;

  let prefix = 0;
  const maxPrefix = Math.min(4, a.length, b.length);
  for (let i = 0; i < maxPrefix; i++) {
    if (a[i] === b[i]) prefix++;
    else break;
  }

  return jaro + prefix * 0.1 * (1 - jaro);
}

export function calculateNameMatchScore(nameA: string, nameB: string): number {
  const normA = normalizeName(nameA);
  const normB = normalizeName(nameB);
  if (!normA || !normB) return 0;
  if (normA === normB) return 1;

  const sortedA = normA.split(' ').sort().join(' ');
  const sortedB = normB.split(' ').sort().join(' ');
  if (sortedA === sortedB) return 0.98;

  const jwDirect = calculateJaroWinklerSimilarity(normA, normB);
  const jwSorted = calculateJaroWinklerSimilarity(sortedA, sortedB);
  const best = Math.max(jwDirect, jwSorted * 0.98);

  if (best >= 0.8) return best;
  if (best >= 0.65) return best * 0.5;
  return 0;
}

export interface IncomingComparisonInput {
  fullName: string;
  phone?: string | null;
  dateOfBirth: string;
  gender: string;
  district: string;
  aadharHash?: string | null;
}

export interface ExistingComparisonRecord {
  id: number;
  nirmaanId: string;
  fullName: string;
  phone?: string | null;
  dateOfBirth: string;
  gender: string;
  district: string;
  state: string;
  currentStage: string;
  status: string;
  registrationStatus: string;
  govtIdType?: string | null;
  govtIdNumberHash?: string | null;
  enrolledPrograms: string[];
}

export function scoreDuplicateCandidate(
  incoming: IncomingComparisonInput,
  existing: ExistingComparisonRecord,
  config: DuplicateDetectionConfig = DEFAULT_DUPLICATE_CONFIG
): {
  similarityScore: number;
  severity: MatchSeverityTier | 'below_threshold';
  result: DuplicateCandidateMatch;
} {
  const w = config.weights;

  const normInName = normalizeName(incoming.fullName);
  const normExName = normalizeName(existing.fullName);
  const nameApplicable = Boolean(normInName && normExName);
  const nameSim = nameApplicable ? calculateNameMatchScore(normInName, normExName) : 0;
  const nameMatched = nameSim >= 0.8;

  const normInPhone = normalizeMobileNumber(incoming.phone);
  const normExPhone = normalizeMobileNumber(existing.phone);
  const phoneApplicable = Boolean(normInPhone && normExPhone);
  const phoneMatched = phoneApplicable && normInPhone === normExPhone;

  const normInDob = normalizeDateOfBirth(incoming.dateOfBirth);
  const normExDob = normalizeDateOfBirth(existing.dateOfBirth);
  const dobApplicable = Boolean(normInDob && normExDob);
  const dobMatched = dobApplicable && normInDob === normExDob;

  const normInGender = normalizeGender(incoming.gender);
  const normExGender = normalizeGender(existing.gender);
  const genderApplicable = Boolean(normInGender && normExGender);
  const genderMatched = genderApplicable && normInGender === normExGender;

  const normInDistrict = normalizeDistrictValue(incoming.district);
  const normExDistrict = normalizeDistrictValue(existing.district);
  const districtApplicable = Boolean(normInDistrict && normExDistrict);
  const districtMatched = districtApplicable && normInDistrict === normExDistrict;

  const inAadharHash = String(incoming.aadharHash ?? '').trim();
  const exAadharHash = String(existing.govtIdNumberHash ?? '').trim();
  const aadharApplicable = Boolean(
    inAadharHash &&
      exAadharHash &&
      String(existing.govtIdType ?? '').trim().toLowerCase() === 'aadhar'
  );
  const aadharMatched = aadharApplicable && inAadharHash === exAadharHash;

  const comparisons: FieldComparisonResult[] = [
    {
      field: 'fullName',
      label: 'Full Name',
      weight: w.fullName,
      applicable: nameApplicable,
      matched: nameMatched,
      similarity: nameSim,
      incomingDisplay: incoming.fullName.trim(),
      existingDisplay: existing.fullName,
    },
    {
      field: 'phone',
      label: 'Mobile Number',
      weight: w.phone,
      applicable: phoneApplicable,
      matched: phoneMatched,
      similarity: phoneMatched ? 1 : 0,
      incomingDisplay: incoming.phone?.trim() || '—',
      existingDisplay: maskMobileNumber(existing.phone),
    },
    {
      field: 'dateOfBirth',
      label: 'Date of Birth',
      weight: w.dateOfBirth,
      applicable: dobApplicable,
      matched: dobMatched,
      similarity: dobMatched ? 1 : 0,
      incomingDisplay: normInDob || '—',
      existingDisplay: normExDob || '—',
    },
    {
      field: 'gender',
      label: 'Gender',
      weight: w.gender,
      applicable: genderApplicable,
      matched: genderMatched,
      similarity: genderMatched ? 1 : 0,
      incomingDisplay: incoming.gender.trim() || '—',
      existingDisplay: existing.gender || '—',
    },
    {
      field: 'district',
      label: 'District',
      weight: w.district,
      applicable: districtApplicable,
      matched: districtMatched,
      similarity: districtMatched ? 1 : 0,
      incomingDisplay: incoming.district.trim() || '—',
      existingDisplay: existing.district || '—',
    },
    {
      field: 'aadhar',
      label: 'Aadhaar Number',
      weight: w.aadhar,
      applicable: aadharApplicable,
      matched: aadharMatched,
      similarity: aadharMatched ? 1 : 0,
      incomingDisplay: inAadharHash ? 'Provided (hidden)' : 'Not provided',
      existingDisplay: aadharMatched
        ? 'Verified Match (hidden for privacy)'
        : exAadharHash
        ? 'On file (mismatch)'
        : 'Not on file',
    },
  ];

  let applicableWeight = 0;
  let matchedWeight = 0;
  for (const c of comparisons) {
    if (!c.applicable) continue;
    applicableWeight += c.weight;
    matchedWeight += c.weight * c.similarity;
  }

  let pct = applicableWeight > 0 ? (matchedWeight / applicableWeight) * 100 : 0;

  // Safeguard 1: Sparse records (< 50 applicable weight) must not cross threshold
  if (applicableWeight < 50) {
    pct = 0;
  }

  // Safeguard 2: Weak-field-only guard — if all strong identifiers (mobile, DOB, Aadhaar) fail to match,
  // prevent shared name + gender + district alone from triggering a duplicate warning.
  if (!phoneMatched && !dobMatched && !aadharMatched) {
    pct = Math.min(pct, Math.max(0, config.thresholdPct - 5));
  }

  // Safeguard 3: High-confidence triad guard — exact mobile + DOB + strong name (>= 0.85)
  // triggers a duplicate alert even if district/gender entries differ.
  if (nameSim >= 0.85 && phoneMatched && dobMatched) {
    pct = Math.max(pct, 88);
  }

  // Safeguard 4: Cross-program identity guard — exact Aadhaar + DOB + strong name triggers
  // high-confidence duplicate alert even when phone/district changed across programs.
  if (aadharMatched && nameSim >= 0.85 && dobMatched) {
    pct = Math.max(pct, 90);
  }

  const similarityScore = Math.max(0, Math.min(100, Math.round(pct)));

  const severity: MatchSeverityTier | 'below_threshold' =
    similarityScore < config.thresholdPct
      ? 'below_threshold'
      : similarityScore === 100
      ? 'exact'
      : similarityScore >= 90
      ? 'high'
      : 'potential';

  const matchingFields = comparisons
    .filter((c) => c.applicable && c.matched)
    .map((c) => c.label);
  const nonMatchingFields = comparisons
    .filter((c) => c.applicable && !c.matched)
    .map((c) => c.label);

  return {
    similarityScore,
    severity,
    result: {
      beneficiaryId: existing.id,
      nirmaanId: existing.nirmaanId,
      fullName: existing.fullName,
      maskedPhone: maskMobileNumber(existing.phone),
      dateOfBirth: existing.dateOfBirth,
      gender: existing.gender,
      district: existing.district,
      state: existing.state,
      currentStage: existing.currentStage,
      status: existing.status,
      registrationStatus: existing.registrationStatus,
      enrolledPrograms: existing.enrolledPrograms,
      similarityScore,
      severity: severity === 'below_threshold' ? 'potential' : severity,
      matchingFields,
      nonMatchingFields,
      fieldComparisons: comparisons.filter((c) => c.applicable),
    },
  };
}
