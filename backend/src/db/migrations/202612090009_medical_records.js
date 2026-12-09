export async function up(knex) {
  await knex.raw(`
    CREATE TABLE medical_records (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      animal_id UUID NOT NULL REFERENCES animals(id) ON DELETE CASCADE,
      record_type VARCHAR(40) NOT NULL
        CHECK (record_type IN (
          'VACCINATION', 'DEWORMING', 'STERILIZATION',
          'DIAGNOSIS', 'MEDICATION', 'VET_VISIT', 'TREATMENT'
        )),
      title VARCHAR(160) NOT NULL,
      description TEXT NOT NULL,
      medication_info TEXT NULL,
      vet_clinic_name VARCHAR(160) NULL,
      vet_name VARCHAR(120) NULL,
      document_url TEXT NULL,
      treatment_date DATE NOT NULL,
      added_by UUID NOT NULL REFERENCES users(id),
      organization_id UUID NULL REFERENCES organizations(id),
      verification_status VARCHAR(30) NOT NULL DEFAULT 'USER_ENTERED'
        CHECK (verification_status IN ('USER_ENTERED', 'VET_VERIFIED')),
      verified_by UUID NULL REFERENCES users(id),
      verified_at TIMESTAMPTZ NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE INDEX idx_medical_animal_date ON medical_records (animal_id, treatment_date DESC, created_at DESC);
  `);
}

export async function down(knex) {
  await knex.raw(`
    DROP INDEX IF EXISTS idx_medical_animal_date;
    DROP TABLE IF EXISTS medical_records CASCADE;
  `);
}
