export const ALLOWED_GENDERS = ['Female', 'Male', 'Other'] as const;

export const ALLOWED_EDUCATION_LEVELS = [
  'Grade 8',
  'Grade 9',
  'Grade 10 Completed',
  'Grade 12 Completed',
  'ITI / Diploma',
  'Graduate',
] as const;

export const ALLOWED_INCOME_BANDS = [
  'Below ₹1.5L / yr',
  '₹1.5L – ₹3.0L / yr',
  'Above ₹3.0L / yr',
] as const;

export const ALLOWED_GOVT_ID_TYPES = ['Aadhar', 'PAN', 'Voter', 'Other'] as const;

export const ALLOWED_PROOF_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
] as const;

export const MAX_PROOF_BYTES = 2 * 1024 * 1024;

export interface BeneficiaryRegistrationFields {
  fullName: string;
  dateOfBirth: string;
  gender: string;
  guardianName?: string;
  phone: string;
  email: string;
  district: string;
  state: string;
  educationLevel: string;
  householdIncomeBand: string;
  govtIdType: string;
  govtIdNumber: string;
  govtIdProofName: string;
  govtIdProofMime: string;
  govtIdProofData: string;
  initialProgramCode: string;
  cohort: string;
  centerName: string;
  enrolledDate: string;
}

export type BeneficiaryFieldErrors = Partial<
  Record<keyof BeneficiaryRegistrationFields, string>
>;

const NAME_REGEX = /^[\p{L}][\p{L}\s.'-]{1,99}$/u;
const PLACE_REGEX = /^[\p{L}][\p{L}0-9\s.'()-]{1,79}$/u;
const COHORT_REGEX = /^[A-Za-z0-9][A-Za-z0-9\s\-–/&.()]{1,79}$/;
const CENTER_REGEX = /^[\p{L}0-9][\p{L}0-9\s,.'\-/&()]{2,119}$/u;
const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const DONOR_NAME_REGEX = /^[\p{L}0-9][\p{L}0-9\s.,'&()/-]{1,119}$/u;

export function isValidEmail(email: string): boolean {
  const trimmed = email.trim();
  return trimmed.length <= 160 && EMAIL_REGEX.test(trimmed);
}

export function validateOptionalDonorName(raw: unknown): {
  valid: boolean;
  value: string | null;
  error?: string;
} {
  const trimmed = String(raw ?? '').trim();
  if (!trimmed) {
    return { valid: true, value: null };
  }
  if (trimmed.length < 2 || trimmed.length > 120 || !DONOR_NAME_REGEX.test(trimmed)) {
    return {
      valid: false,
      value: null,
      error: 'Donor name must be 2–120 valid characters.',
    };
  }
  return { valid: true, value: trimmed };
}

function isValidIsoDate(dateStr: string): boolean {
  if (!DATE_REGEX.test(dateStr)) return false;
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

function getAgeYears(dob: string, refDateStr: string): number {
  const [by, bm, bd] = dob.split('-').map(Number);
  const [ry, rm, rd] = refDateStr.split('-').map(Number);
  let age = ry - by;
  if (rm < bm || (rm === bm && rd < bd)) {
    age--;
  }
  return age;
}

export function normalizePhoneInput(raw: string): string {
  return raw.replace(/[\s\-()]/g, '');
}

export function validateBeneficiaryRegistrationInput(
  raw: Partial<BeneficiaryRegistrationFields>,
  validProgramCodes?: string[]
): {
  valid: boolean;
  errors: BeneficiaryFieldErrors;
  sanitized: BeneficiaryRegistrationFields;
} {
  const errors: BeneficiaryFieldErrors = {};

  const fullName = String(raw.fullName ?? '').trim();
  const dateOfBirth = String(raw.dateOfBirth ?? '').trim();
  const gender = String(raw.gender ?? '').trim();
  const guardianName = String(raw.guardianName ?? '').trim();
  const phone = String(raw.phone ?? '').trim();
  const email = String(raw.email ?? '').trim().toLowerCase();
  const district = String(raw.district ?? '').trim();
  const state = String(raw.state ?? '').trim();
  const educationLevel = String(raw.educationLevel ?? '').trim();
  const householdIncomeBand = String(raw.householdIncomeBand ?? '').trim();
  const govtIdType = String(raw.govtIdType ?? '').trim();
  const rawGovtIdNumber = String(raw.govtIdNumber ?? '').trim();
  const govtIdProofName = String(raw.govtIdProofName ?? '').trim().slice(0, 180);
  const rawGovtIdProofMime = String(raw.govtIdProofMime ?? '').trim().toLowerCase();
  const govtIdProofData = String(raw.govtIdProofData ?? '').trim();
  const initialProgramCode = String(raw.initialProgramCode ?? '').trim();
  const cohort = String(raw.cohort ?? '').trim();
  const centerName = String(raw.centerName ?? '').trim();
  const enrolledDate = String(raw.enrolledDate ?? '').trim();

  const today = new Date().toISOString().slice(0, 10);

  if (!fullName) {
    errors.fullName = 'Full name is required.';
  } else if (fullName.length < 2 || fullName.length > 100 || !NAME_REGEX.test(fullName)) {
    errors.fullName =
      'Enter a valid full name (2–100 letters; no numbers or special symbols).';
  }

  if (!dateOfBirth) {
    errors.dateOfBirth = 'Date of birth is required.';
  } else if (!isValidIsoDate(dateOfBirth)) {
    errors.dateOfBirth = 'Enter a valid date of birth (YYYY-MM-DD).';
  } else if (dateOfBirth > today) {
    errors.dateOfBirth = 'Date of birth cannot be in the future.';
  } else {
    const age = getAgeYears(dateOfBirth, today);
    if (age < 5 || age > 45) {
      errors.dateOfBirth = 'Beneficiary age must be between 5 and 45 years.';
    }
  }

  if (!ALLOWED_GENDERS.includes(gender as (typeof ALLOWED_GENDERS)[number])) {
    errors.gender = 'Select a valid gender option.';
  }

  if (
    !ALLOWED_EDUCATION_LEVELS.includes(
      educationLevel as (typeof ALLOWED_EDUCATION_LEVELS)[number]
    )
  ) {
    errors.educationLevel = 'Select a valid education level.';
  }

  if (guardianName) {
    if (
      guardianName.length < 2 ||
      guardianName.length > 100 ||
      !NAME_REGEX.test(guardianName)
    ) {
      errors.guardianName =
        'Guardian name must be 2–100 letters without numbers or special symbols.';
    }
  }

  if (!phone) {
    errors.phone = 'Contact phone number is required.';
  } else {
    const compact = normalizePhoneInput(phone);
    const validIndianOrIntl =
      /^[6-9]\d{9}$/.test(compact) || /^\+[1-9]\d{9,14}$/.test(compact);
    if (!validIndianOrIntl) {
      errors.phone =
        'Enter a valid 10-digit mobile number (e.g. 9848011204 or +91 9848011204).';
    }
  }

  if (!email) {
    errors.email = 'Beneficiary email address is required.';
  } else if (!isValidEmail(email)) {
    errors.email = 'Enter a valid email address (e.g. student@gmail.com).';
  }

  if (!district) {
    errors.district = 'District is required.';
  } else if (district.length < 2 || district.length > 80 || !PLACE_REGEX.test(district)) {
    errors.district = 'Enter a valid district name (2–80 letters).';
  }

  if (!state) {
    errors.state = 'State is required.';
  } else if (state.length < 2 || state.length > 80 || !PLACE_REGEX.test(state)) {
    errors.state = 'Enter a valid state name (2–80 letters).';
  }

  if (
    !ALLOWED_INCOME_BANDS.includes(
      householdIncomeBand as (typeof ALLOWED_INCOME_BANDS)[number]
    )
  ) {
    errors.householdIncomeBand = 'Select a valid household income band.';
  }

  if (!initialProgramCode) {
    errors.initialProgramCode = 'Entry program is required.';
  } else if (
    validProgramCodes &&
    validProgramCodes.length > 0 &&
    !validProgramCodes.includes(initialProgramCode)
  ) {
    errors.initialProgramCode = 'Select a valid Nirmaan entry program.';
  }

  if (!cohort) {
    errors.cohort = 'Cohort / batch is required.';
  } else if (cohort.length < 2 || cohort.length > 80 || !COHORT_REGEX.test(cohort)) {
    errors.cohort = 'Enter a valid cohort name (2–80 characters).';
  }

  if (!centerName) {
    errors.centerName = 'School / training center is required.';
  } else if (
    centerName.length < 3 ||
    centerName.length > 120 ||
    !CENTER_REGEX.test(centerName)
  ) {
    errors.centerName = 'Enter a valid school or center name (3–120 characters).';
  }

  if (!enrolledDate) {
    errors.enrolledDate = 'Enrollment date is required.';
  } else if (!isValidIsoDate(enrolledDate)) {
    errors.enrolledDate = 'Enter a valid enrollment date (YYYY-MM-DD).';
  } else {
    const maxDate = new Date();
    maxDate.setFullYear(maxDate.getFullYear() + 1);
    const maxIso = maxDate.toISOString().slice(0, 10);
    if (enrolledDate < '2000-01-01' || enrolledDate > maxIso) {
      errors.enrolledDate =
        'Enrollment date must be between 2000-01-01 and 1 year from today.';
    } else if (dateOfBirth && isValidIsoDate(dateOfBirth) && enrolledDate <= dateOfBirth) {
      errors.enrolledDate = 'Enrollment date must be after date of birth.';
    }
  }

  let sanitizedGovtIdNumber = '';
  let sanitizedProofMime = '';

  if (
    !govtIdType ||
    !ALLOWED_GOVT_ID_TYPES.includes(govtIdType as (typeof ALLOWED_GOVT_ID_TYPES)[number])
  ) {
    errors.govtIdType = 'Select a valid Govt. ID type (Aadhar, PAN, Voter, or Other).';
  }

  if (!rawGovtIdNumber) {
    errors.govtIdNumber = 'Enter the Govt. ID number.';
  } else if (govtIdType === 'Aadhar') {
    const compact = rawGovtIdNumber.replace(/\s+/g, '');
    if (!/^\d{12}$/.test(compact)) {
      errors.govtIdNumber = 'Aadhar number must be exactly 12 digits.';
    } else {
      sanitizedGovtIdNumber = compact;
    }
  } else if (govtIdType === 'PAN') {
    const compact = rawGovtIdNumber.replace(/\s+/g, '').toUpperCase();
    if (!/^[A-Z]{5}[0-9]{4}[A-Z]$/.test(compact)) {
      errors.govtIdNumber = 'Enter a valid 10-character PAN (e.g. ABCDE1234F).';
    } else {
      sanitizedGovtIdNumber = compact;
    }
  } else if (govtIdType === 'Voter') {
    const compact = rawGovtIdNumber.replace(/\s+/g, '').toUpperCase();
    if (!/^[A-Z0-9/\-]{6,20}$/.test(compact)) {
      errors.govtIdNumber = 'Enter a valid Voter ID (6–20 alphanumeric characters).';
    } else {
      sanitizedGovtIdNumber = compact;
    }
  } else if (govtIdType === 'Other') {
    if (!/^[A-Za-z0-9\s/\-]{4,30}$/.test(rawGovtIdNumber)) {
      errors.govtIdNumber = 'Enter a valid ID number (4–30 characters).';
    } else {
      sanitizedGovtIdNumber = rawGovtIdNumber;
    }
  } else {
    sanitizedGovtIdNumber = rawGovtIdNumber;
  }

  if (!govtIdProofData) {
    errors.govtIdProofData = 'Attach an ID proof file (PDF, JPG, PNG, or WEBP up to 2 MB).';
  } else {
    const match = /^data:(image\/(?:jpeg|png|webp)|application\/pdf);base64,([A-Za-z0-9+/=]+)$/.exec(
      govtIdProofData
    );
    if (!match) {
      errors.govtIdProofData = 'Proof must be a valid PDF, JPG, PNG, or WEBP file.';
    } else {
      const mime = match[1];
      const b64 = match[2];
      const padding = b64.endsWith('==') ? 2 : b64.endsWith('=') ? 1 : 0;
      const decodedBytes = Math.floor((b64.length * 3) / 4) - padding;
      if (decodedBytes <= 0 || decodedBytes > MAX_PROOF_BYTES) {
        errors.govtIdProofData = 'Proof file size must be 2 MB or smaller.';
      } else if (rawGovtIdProofMime && rawGovtIdProofMime !== mime) {
        errors.govtIdProofData = 'Uploaded file type does not match its MIME header.';
      } else {
        sanitizedProofMime = mime;
      }
    }
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
    sanitized: {
      fullName,
      dateOfBirth,
      gender,
      guardianName,
      phone,
      email,
      district,
      state,
      educationLevel,
      householdIncomeBand,
      govtIdType,
      govtIdNumber: sanitizedGovtIdNumber,
      govtIdProofName: govtIdProofData ? govtIdProofName || 'govt-id-proof' : '',
      govtIdProofMime: sanitizedProofMime,
      govtIdProofData,
      initialProgramCode,
      cohort,
      centerName,
      enrolledDate,
    },
  };
}

export interface RegistryRegistrationFields {
  fullName: string;
  email: string;
  phone?: string;
  district: string;
  state: string;
  centerName: string;
  designation?: string;
}

export type RegistryFieldErrors = Partial<
  Record<keyof RegistryRegistrationFields, string>
>;

export function validateRegistryInput(raw: Partial<RegistryRegistrationFields>): {
  valid: boolean;
  errors: RegistryFieldErrors;
  sanitized: RegistryRegistrationFields;
} {
  const errors: RegistryFieldErrors = {};

  const fullName = String(raw.fullName ?? '').trim();
  const email = String(raw.email ?? '').trim().toLowerCase();
  const phone = String(raw.phone ?? '').trim();
  const district = String(raw.district ?? '').trim();
  const state = String(raw.state ?? '').trim();
  const centerName = String(raw.centerName ?? '').trim();
  const designation = String(raw.designation ?? '').trim();

  if (!fullName) {
    errors.fullName = 'Full name is required.';
  } else if (fullName.length < 2 || fullName.length > 100 || !NAME_REGEX.test(fullName)) {
    errors.fullName =
      'Enter a valid full name (2–100 letters; no numbers or special symbols).';
  }

  if (!email) {
    errors.email = 'Google email address is required.';
  } else if (!isValidEmail(email)) {
    errors.email = 'Enter a valid email address (e.g. coordinator@gmail.com).';
  }

  if (phone) {
    const compact = normalizePhoneInput(phone);
    const validIndianOrIntl =
      /^[6-9]\d{9}$/.test(compact) || /^\+[1-9]\d{9,14}$/.test(compact);
    if (!validIndianOrIntl) {
      errors.phone =
        'Enter a valid 10-digit mobile number (e.g. 9848011204 or +91 9848011204).';
    }
  }

  if (!district) {
    errors.district = 'Assigned district is required.';
  } else if (district.length < 2 || district.length > 80 || !PLACE_REGEX.test(district)) {
    errors.district = 'Enter a valid district name (2–80 letters).';
  }

  if (!state) {
    errors.state = 'State is required.';
  } else if (state.length < 2 || state.length > 80 || !PLACE_REGEX.test(state)) {
    errors.state = 'Enter a valid state name (2–80 letters).';
  }

  if (!centerName) {
    errors.centerName = 'Center / office name is required.';
  } else if (
    centerName.length < 3 ||
    centerName.length > 120 ||
    !CENTER_REGEX.test(centerName)
  ) {
    errors.centerName = 'Enter a valid center or office name (3–120 characters).';
  }

  if (designation && (designation.length < 2 || designation.length > 80)) {
    errors.designation = 'Designation must be 2–80 characters.';
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
    sanitized: {
      fullName,
      email,
      phone,
      district,
      state,
      centerName,
      designation,
    },
  };
}

export interface AdminGrantFields {
  fullName: string;
  email: string;
  designation?: string;
}

export type AdminGrantFieldErrors = Partial<
  Record<keyof AdminGrantFields, string>
>;

export function validateAdminGrantInput(raw: Partial<AdminGrantFields>): {
  valid: boolean;
  errors: AdminGrantFieldErrors;
  sanitized: AdminGrantFields;
} {
  const errors: AdminGrantFieldErrors = {};

  const fullName = String(raw.fullName ?? '').trim();
  const email = String(raw.email ?? '').trim().toLowerCase();
  const designation = String(raw.designation ?? '').trim();

  if (!fullName) {
    errors.fullName = 'Full name is required.';
  } else if (fullName.length < 2 || fullName.length > 100 || !NAME_REGEX.test(fullName)) {
    errors.fullName =
      'Enter a valid full name (2–100 letters; no numbers or special symbols).';
  }

  if (!email) {
    errors.email = 'Google email address is required.';
  } else if (!isValidEmail(email)) {
    errors.email = 'Enter a valid Google email address (e.g. colleague@gmail.com).';
  }

  if (designation && (designation.length < 2 || designation.length > 80)) {
    errors.designation = 'Designation must be 2–80 characters.';
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
    sanitized: {
      fullName,
      email,
      designation,
    },
  };
}
