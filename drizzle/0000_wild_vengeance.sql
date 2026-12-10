CREATE TABLE "audit_logs" (
	"id" serial PRIMARY KEY NOT NULL,
	"actor_uid" text NOT NULL,
	"actor_email" text NOT NULL,
	"actor_role" text NOT NULL,
	"action" text NOT NULL,
	"target_type" text NOT NULL,
	"target_id" text NOT NULL,
	"details" text,
	"created_at" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE "beneficiaries" (
	"id" serial PRIMARY KEY NOT NULL,
	"nirmaan_id" text NOT NULL,
	"full_name" text NOT NULL,
	"date_of_birth" text NOT NULL,
	"gender" text NOT NULL,
	"guardian_name" text,
	"phone" text,
	"district" text NOT NULL,
	"state" text NOT NULL,
	"education_level" text NOT NULL,
	"household_income_band" text NOT NULL,
	"current_stage" text NOT NULL,
	"status" text DEFAULT 'Active' NOT NULL,
	"registration_status" text DEFAULT 'Approved' NOT NULL,
	"firebase_uid" text,
	"created_by_uid" text,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now(),
	CONSTRAINT "beneficiaries_nirmaan_id_unique" UNIQUE("nirmaan_id"),
	CONSTRAINT "beneficiaries_firebase_uid_unique" UNIQUE("firebase_uid")
);
--> statement-breakpoint
CREATE TABLE "enrollments" (
	"id" serial PRIMARY KEY NOT NULL,
	"beneficiary_id" integer NOT NULL,
	"program_id" integer NOT NULL,
	"cohort" text NOT NULL,
	"center_name" text NOT NULL,
	"enrolled_date" text NOT NULL,
	"exit_date" text,
	"enrollment_status" text NOT NULL,
	"attendance_pct" integer DEFAULT 90,
	"assessment_score" integer,
	"outcome_summary" text,
	"created_at" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE "lifecycle_events" (
	"id" serial PRIMARY KEY NOT NULL,
	"beneficiary_id" integer NOT NULL,
	"program_id" integer,
	"event_type" text NOT NULL,
	"title" text NOT NULL,
	"notes" text,
	"event_date" text NOT NULL,
	"recorded_by" text NOT NULL,
	"created_at" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE "programs" (
	"id" serial PRIMARY KEY NOT NULL,
	"code" text NOT NULL,
	"name" text NOT NULL,
	"stage_order" integer NOT NULL,
	"category" text NOT NULL,
	"min_age" integer NOT NULL,
	"max_age" integer NOT NULL,
	"description" text NOT NULL,
	"next_program_code" text,
	"eligibility_criteria" text NOT NULL,
	"created_at" timestamp DEFAULT now(),
	CONSTRAINT "programs_code_unique" UNIQUE("code")
);
--> statement-breakpoint
CREATE TABLE "transition_recommendations" (
	"id" serial PRIMARY KEY NOT NULL,
	"beneficiary_id" integer NOT NULL,
	"from_program_id" integer NOT NULL,
	"to_program_id" integer NOT NULL,
	"eligibility_reason" text NOT NULL,
	"priority" text DEFAULT 'High' NOT NULL,
	"status" text DEFAULT 'Pending Review' NOT NULL,
	"reviewed_by_uid" text,
	"notes" text,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" serial PRIMARY KEY NOT NULL,
	"uid" text NOT NULL,
	"email" text NOT NULL,
	"name" text,
	"role" text DEFAULT 'BENEFICIARY' NOT NULL,
	"account_status" text DEFAULT 'Active' NOT NULL,
	"role_assigned_by" text,
	"role_assigned_at" timestamp,
	"created_at" timestamp DEFAULT now(),
	CONSTRAINT "users_uid_unique" UNIQUE("uid")
);
--> statement-breakpoint
ALTER TABLE "enrollments" ADD CONSTRAINT "enrollments_beneficiary_id_beneficiaries_id_fk" FOREIGN KEY ("beneficiary_id") REFERENCES "public"."beneficiaries"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "enrollments" ADD CONSTRAINT "enrollments_program_id_programs_id_fk" FOREIGN KEY ("program_id") REFERENCES "public"."programs"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lifecycle_events" ADD CONSTRAINT "lifecycle_events_beneficiary_id_beneficiaries_id_fk" FOREIGN KEY ("beneficiary_id") REFERENCES "public"."beneficiaries"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lifecycle_events" ADD CONSTRAINT "lifecycle_events_program_id_programs_id_fk" FOREIGN KEY ("program_id") REFERENCES "public"."programs"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transition_recommendations" ADD CONSTRAINT "transition_recommendations_beneficiary_id_beneficiaries_id_fk" FOREIGN KEY ("beneficiary_id") REFERENCES "public"."beneficiaries"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transition_recommendations" ADD CONSTRAINT "transition_recommendations_from_program_id_programs_id_fk" FOREIGN KEY ("from_program_id") REFERENCES "public"."programs"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transition_recommendations" ADD CONSTRAINT "transition_recommendations_to_program_id_programs_id_fk" FOREIGN KEY ("to_program_id") REFERENCES "public"."programs"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_audit_logs_created" ON "audit_logs" USING btree ("created_at","id");--> statement-breakpoint
CREATE INDEX "idx_beneficiaries_district" ON "beneficiaries" USING btree ("district");--> statement-breakpoint
CREATE INDEX "idx_beneficiaries_stage" ON "beneficiaries" USING btree ("current_stage");--> statement-breakpoint
CREATE INDEX "idx_beneficiaries_status" ON "beneficiaries" USING btree ("status");--> statement-breakpoint
CREATE INDEX "idx_beneficiaries_updated" ON "beneficiaries" USING btree ("updated_at","id");--> statement-breakpoint
CREATE INDEX "idx_beneficiaries_name" ON "beneficiaries" USING btree ("full_name");--> statement-breakpoint
CREATE INDEX "idx_enrollments_beneficiary" ON "enrollments" USING btree ("beneficiary_id");--> statement-breakpoint
CREATE INDEX "idx_enrollments_program" ON "enrollments" USING btree ("program_id");--> statement-breakpoint
CREATE INDEX "idx_enrollments_status" ON "enrollments" USING btree ("enrollment_status");--> statement-breakpoint
CREATE INDEX "idx_events_beneficiary_date" ON "lifecycle_events" USING btree ("beneficiary_id","event_date","id");--> statement-breakpoint
CREATE INDEX "idx_transitions_beneficiary" ON "transition_recommendations" USING btree ("beneficiary_id");--> statement-breakpoint
CREATE INDEX "idx_transitions_status_created" ON "transition_recommendations" USING btree ("status","created_at");--> statement-breakpoint
CREATE INDEX "idx_transitions_to_program" ON "transition_recommendations" USING btree ("to_program_id");