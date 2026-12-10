import { createPool } from './index.ts';
import { hashGovtIdIdentifier } from './duplicateDetection.ts';
import { normalizeMobileNumber, normalizeName } from '../lib/duplicateDetection.ts';

async function migrateRbac() {
  const pool = createPool();
  const statements = [
    `ALTER TABLE users ALTER COLUMN role SET DEFAULT 'BENEFICIARY'`,
    `ALTER TABLE users ADD COLUMN IF NOT EXISTS account_status text NOT NULL DEFAULT 'Active'`,
    `ALTER TABLE users ADD COLUMN IF NOT EXISTS role_assigned_by text`,
    `ALTER TABLE users ADD COLUMN IF NOT EXISTS role_assigned_at timestamp`,
    `UPDATE users SET role = 'REGISTRY' WHERE role = 'coordinator'`,
    `ALTER TABLE beneficiaries ADD COLUMN IF NOT EXISTS registration_status text NOT NULL DEFAULT 'Approved'`,
    `ALTER TABLE beneficiaries ADD COLUMN IF NOT EXISTS donor_name text`,
    `ALTER TABLE beneficiaries ADD COLUMN IF NOT EXISTS firebase_uid text`,
    `ALTER TABLE beneficiaries ADD COLUMN IF NOT EXISTS email text`,
    `ALTER TABLE beneficiaries ADD COLUMN IF NOT EXISTS govt_id_type text`,
    `ALTER TABLE beneficiaries ADD COLUMN IF NOT EXISTS govt_id_number text`,
    `ALTER TABLE beneficiaries ADD COLUMN IF NOT EXISTS govt_id_proof_name text`,
    `ALTER TABLE beneficiaries ADD COLUMN IF NOT EXISTS govt_id_proof_mime text`,
    `ALTER TABLE beneficiaries ADD COLUMN IF NOT EXISTS govt_id_proof_data text`,
    `ALTER TABLE beneficiaries ADD COLUMN IF NOT EXISTS normalized_name text`,
    `ALTER TABLE beneficiaries ADD COLUMN IF NOT EXISTS normalized_phone text`,
    `ALTER TABLE beneficiaries ADD COLUMN IF NOT EXISTS govt_id_number_hash text`,
    `CREATE INDEX IF NOT EXISTS idx_beneficiaries_dob ON beneficiaries USING btree (date_of_birth)`,
    `CREATE INDEX IF NOT EXISTS idx_beneficiaries_norm_phone ON beneficiaries USING btree (normalized_phone)`,
    `CREATE INDEX IF NOT EXISTS idx_beneficiaries_norm_name ON beneficiaries USING btree (normalized_name)`,
    `CREATE INDEX IF NOT EXISTS idx_beneficiaries_govt_id_hash ON beneficiaries USING btree (govt_id_number_hash)`,
    `DO $$ BEGIN
       IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'beneficiaries_firebase_uid_unique') THEN
         ALTER TABLE beneficiaries ADD CONSTRAINT beneficiaries_firebase_uid_unique UNIQUE (firebase_uid);
       END IF;
     END $$`,
    `DO $$ BEGIN
       IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'beneficiaries_email_unique') THEN
         ALTER TABLE beneficiaries ADD CONSTRAINT beneficiaries_email_unique UNIQUE (email);
       END IF;
     END $$`,
    `CREATE TABLE IF NOT EXISTS audit_logs (
       id serial PRIMARY KEY NOT NULL,
       actor_uid text NOT NULL,
       actor_email text NOT NULL,
       actor_role text NOT NULL,
       action text NOT NULL,
       target_type text NOT NULL,
       target_id text NOT NULL,
       details text,
       created_at timestamp DEFAULT now()
     )`,
    `CREATE INDEX IF NOT EXISTS idx_audit_logs_created ON audit_logs USING btree (created_at, id)`,
    `CREATE TABLE IF NOT EXISTS registry (
       id serial PRIMARY KEY NOT NULL,
       registry_code text NOT NULL,
       full_name text NOT NULL,
       email text NOT NULL,
       phone text,
       district text NOT NULL,
       state text NOT NULL,
       center_name text NOT NULL,
       designation text,
       status text DEFAULT 'Active' NOT NULL,
       firebase_uid text,
       created_by_uid text,
       created_at timestamp DEFAULT now(),
       updated_at timestamp DEFAULT now(),
       CONSTRAINT registry_registry_code_unique UNIQUE (registry_code),
       CONSTRAINT registry_email_unique UNIQUE (email),
       CONSTRAINT registry_firebase_uid_unique UNIQUE (firebase_uid)
     )`,
    `CREATE INDEX IF NOT EXISTS idx_registry_district ON registry USING btree (district)`,
    `CREATE TABLE IF NOT EXISTS admin_grants (
       id serial PRIMARY KEY NOT NULL,
       full_name text NOT NULL,
       email text NOT NULL,
       designation text,
       status text DEFAULT 'Pending Sign-In' NOT NULL,
       firebase_uid text,
       granted_by_uid text NOT NULL,
       granted_by_email text NOT NULL,
       activated_at timestamp,
       created_at timestamp DEFAULT now(),
       updated_at timestamp DEFAULT now(),
       CONSTRAINT admin_grants_email_unique UNIQUE (email)
     )`,
    `CREATE INDEX IF NOT EXISTS idx_admin_grants_email ON admin_grants USING btree (email)`,
  ];

  for (const sql of statements) {
    await pool.query(sql);
  }

  // Backfill normalized search & hash columns cleanly for existing records
  const existing = await pool.query<{
    id: number;
    full_name: string;
    phone: string | null;
    govt_id_type: string | null;
    govt_id_number: string | null;
  }>(
    `SELECT id, full_name, phone, govt_id_type, govt_id_number FROM beneficiaries`
  );
  for (const row of existing.rows) {
    const normName = normalizeName(row.full_name) || null;
    const normPhone = normalizeMobileNumber(row.phone) || null;
    const idHash = hashGovtIdIdentifier(row.govt_id_type, row.govt_id_number);
    await pool.query(
      `UPDATE beneficiaries
       SET normalized_name = $1, normalized_phone = $2, govt_id_number_hash = $3
       WHERE id = $4`,
      [normName, normPhone, idHash, row.id]
    );
  }

  console.log('Non-destructive RBAC & duplicate-index migration applied cleanly.');
}

migrateRbac()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('RBAC migration failed:', err);
    process.exit(1);
  });
