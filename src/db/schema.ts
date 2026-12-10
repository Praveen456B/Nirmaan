import { relations } from 'drizzle-orm';
import {
  index,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  name: text('name'),
  role: text('role').notNull().default('BENEFICIARY'),
  accountStatus: text('account_status').notNull().default('Active'),
  roleAssignedBy: text('role_assigned_by'),
  roleAssignedAt: timestamp('role_assigned_at'),
  createdAt: timestamp('created_at').defaultNow(),
});

export const programs = pgTable('programs', {
  id: serial('id').primaryKey(),
  code: text('code').notNull().unique(),
  name: text('name').notNull(),
  stageOrder: integer('stage_order').notNull(),
  category: text('category').notNull(),
  minAge: integer('min_age').notNull(),
  maxAge: integer('max_age').notNull(),
  description: text('description').notNull(),
  nextProgramCode: text('next_program_code'),
  eligibilityCriteria: text('eligibility_criteria').notNull(),
  createdAt: timestamp('created_at').defaultNow(),
});

export const beneficiaries = pgTable(
  'beneficiaries',
  {
    id: serial('id').primaryKey(),
    nirmaanId: text('nirmaan_id').notNull().unique(),
    fullName: text('full_name').notNull(),
    dateOfBirth: text('date_of_birth').notNull(),
    gender: text('gender').notNull(),
    guardianName: text('guardian_name'),
    phone: text('phone'),
    email: text('email').unique(),
    district: text('district').notNull(),
    state: text('state').notNull(),
    educationLevel: text('education_level').notNull(),
    householdIncomeBand: text('household_income_band').notNull(),
    donorName: text('donor_name'),
    govtIdType: text('govt_id_type'),
    govtIdNumber: text('govt_id_number'),
    govtIdProofName: text('govt_id_proof_name'),
    govtIdProofMime: text('govt_id_proof_mime'),
    govtIdProofData: text('govt_id_proof_data'),
    normalizedName: text('normalized_name'),
    normalizedPhone: text('normalized_phone'),
    govtIdNumberHash: text('govt_id_number_hash'),
    currentStage: text('current_stage').notNull(),
    status: text('status').notNull().default('Active'),
    registrationStatus: text('registration_status').notNull().default('Approved'),
    firebaseUid: text('firebase_uid').unique(),
    createdByUid: text('created_by_uid'),
    createdAt: timestamp('created_at').defaultNow(),
    updatedAt: timestamp('updated_at').defaultNow(),
  },
  (t) => [
    index('idx_beneficiaries_district').on(t.district),
    index('idx_beneficiaries_stage').on(t.currentStage),
    index('idx_beneficiaries_status').on(t.status),
    index('idx_beneficiaries_updated').on(t.updatedAt, t.id),
    index('idx_beneficiaries_name').on(t.fullName),
    index('idx_beneficiaries_dob').on(t.dateOfBirth),
    index('idx_beneficiaries_norm_phone').on(t.normalizedPhone),
    index('idx_beneficiaries_norm_name').on(t.normalizedName),
    index('idx_beneficiaries_govt_id_hash').on(t.govtIdNumberHash),
  ]
);

export const enrollments = pgTable(
  'enrollments',
  {
    id: serial('id').primaryKey(),
    beneficiaryId: integer('beneficiary_id')
      .references(() => beneficiaries.id, { onDelete: 'cascade' })
      .notNull(),
    programId: integer('program_id')
      .references(() => programs.id)
      .notNull(),
    cohort: text('cohort').notNull(),
    centerName: text('center_name').notNull(),
    enrolledDate: text('enrolled_date').notNull(),
    exitDate: text('exit_date'),
    enrollmentStatus: text('enrollment_status').notNull(),
    attendancePct: integer('attendance_pct').default(90),
    assessmentScore: integer('assessment_score'),
    outcomeSummary: text('outcome_summary'),
    createdAt: timestamp('created_at').defaultNow(),
  },
  (t) => [
    index('idx_enrollments_beneficiary').on(t.beneficiaryId),
    index('idx_enrollments_program').on(t.programId),
    index('idx_enrollments_status').on(t.enrollmentStatus),
  ]
);

export const transitionRecommendations = pgTable(
  'transition_recommendations',
  {
    id: serial('id').primaryKey(),
    beneficiaryId: integer('beneficiary_id')
      .references(() => beneficiaries.id, { onDelete: 'cascade' })
      .notNull(),
    fromProgramId: integer('from_program_id')
      .references(() => programs.id)
      .notNull(),
    toProgramId: integer('to_program_id')
      .references(() => programs.id)
      .notNull(),
    eligibilityReason: text('eligibility_reason').notNull(),
    priority: text('priority').notNull().default('High'),
    status: text('status').notNull().default('Pending Review'),
    reviewedByUid: text('reviewed_by_uid'),
    notes: text('notes'),
    createdAt: timestamp('created_at').defaultNow(),
    updatedAt: timestamp('updated_at').defaultNow(),
  },
  (t) => [
    index('idx_transitions_beneficiary').on(t.beneficiaryId),
    index('idx_transitions_status_created').on(t.status, t.createdAt),
    index('idx_transitions_to_program').on(t.toProgramId),
  ]
);

export const lifecycleEvents = pgTable(
  'lifecycle_events',
  {
    id: serial('id').primaryKey(),
    beneficiaryId: integer('beneficiary_id')
      .references(() => beneficiaries.id, { onDelete: 'cascade' })
      .notNull(),
    programId: integer('program_id').references(() => programs.id),
    eventType: text('event_type').notNull(),
    title: text('title').notNull(),
    notes: text('notes'),
    eventDate: text('event_date').notNull(),
    recordedBy: text('recorded_by').notNull(),
    createdAt: timestamp('created_at').defaultNow(),
  },
  (t) => [
    index('idx_events_beneficiary_date').on(
      t.beneficiaryId,
      t.eventDate,
      t.id
    ),
  ]
);

export const auditLogs = pgTable(
  'audit_logs',
  {
    id: serial('id').primaryKey(),
    actorUid: text('actor_uid').notNull(),
    actorEmail: text('actor_email').notNull(),
    actorRole: text('actor_role').notNull(),
    action: text('action').notNull(),
    targetType: text('target_type').notNull(),
    targetId: text('target_id').notNull(),
    details: text('details'),
    createdAt: timestamp('created_at').defaultNow(),
  },
  (t) => [index('idx_audit_logs_created').on(t.createdAt, t.id)]
);

export const registry = pgTable(
  'registry',
  {
    id: serial('id').primaryKey(),
    registryCode: text('registry_code').notNull().unique(),
    fullName: text('full_name').notNull(),
    email: text('email').notNull().unique(),
    phone: text('phone'),
    district: text('district').notNull(),
    state: text('state').notNull(),
    centerName: text('center_name').notNull(),
    designation: text('designation'),
    status: text('status').notNull().default('Active'),
    firebaseUid: text('firebase_uid').unique(),
    createdByUid: text('created_by_uid'),
    createdAt: timestamp('created_at').defaultNow(),
    updatedAt: timestamp('updated_at').defaultNow(),
  },
  (t) => [index('idx_registry_district').on(t.district)]
);

export const adminGrants = pgTable(
  'admin_grants',
  {
    id: serial('id').primaryKey(),
    fullName: text('full_name').notNull(),
    email: text('email').notNull().unique(),
    designation: text('designation'),
    status: text('status').notNull().default('Pending Sign-In'),
    firebaseUid: text('firebase_uid'),
    grantedByUid: text('granted_by_uid').notNull(),
    grantedByEmail: text('granted_by_email').notNull(),
    activatedAt: timestamp('activated_at'),
    createdAt: timestamp('created_at').defaultNow(),
    updatedAt: timestamp('updated_at').defaultNow(),
  },
  (t) => [index('idx_admin_grants_email').on(t.email)]
);

export const beneficiariesRelations = relations(beneficiaries, ({ many }) => ({
  enrollments: many(enrollments),
  transitions: many(transitionRecommendations),
  events: many(lifecycleEvents),
}));

export const programsRelations = relations(programs, ({ many }) => ({
  enrollments: many(enrollments),
}));

export const enrollmentsRelations = relations(enrollments, ({ one }) => ({
  beneficiary: one(beneficiaries, {
    fields: [enrollments.beneficiaryId],
    references: [beneficiaries.id],
  }),
  program: one(programs, {
    fields: [enrollments.programId],
    references: [programs.id],
  }),
}));

export const transitionRecommendationsRelations = relations(
  transitionRecommendations,
  ({ one }) => ({
    beneficiary: one(beneficiaries, {
      fields: [transitionRecommendations.beneficiaryId],
      references: [beneficiaries.id],
    }),
    fromProgram: one(programs, {
      fields: [transitionRecommendations.fromProgramId],
      references: [programs.id],
    }),
    toProgram: one(programs, {
      fields: [transitionRecommendations.toProgramId],
      references: [programs.id],
    }),
  })
);

export const lifecycleEventsRelations = relations(
  lifecycleEvents,
  ({ one }) => ({
    beneficiary: one(beneficiaries, {
      fields: [lifecycleEvents.beneficiaryId],
      references: [beneficiaries.id],
    }),
    program: one(programs, {
      fields: [lifecycleEvents.programId],
      references: [programs.id],
    }),
  })
);
