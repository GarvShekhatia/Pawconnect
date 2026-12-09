export async function up(knex) {
  await knex.raw(`
    CREATE TABLE foster_profiles (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id UUID NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
      preferred_species VARCHAR(20) NOT NULL
        CHECK (preferred_species IN ('DOG', 'CAT', 'BOTH')),
      available_from DATE NOT NULL,
      available_until DATE NULL,
      available_space VARCHAR(120) NOT NULL,
      capacity INTEGER NOT NULL DEFAULT 1
        CHECK (capacity >= 1 AND capacity <= 20),
      exact_location GEOGRAPHY(Point, 4326) NOT NULL,
      public_location GEOGRAPHY(Point, 4326) NOT NULL,
      area_label VARCHAR(160) NOT NULL,
      experience TEXT NULL,
      additional_info TEXT NULL,
      status VARCHAR(20) NOT NULL DEFAULT 'AVAILABLE'
        CHECK (status IN ('AVAILABLE', 'PAUSED', 'FULL')),
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE INDEX idx_foster_loc ON foster_profiles USING GIST (public_location);
    CREATE INDEX idx_foster_status_species ON foster_profiles (status, preferred_species);

    CREATE TABLE foster_requests (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      animal_id UUID NOT NULL REFERENCES animals(id) ON DELETE CASCADE,
      foster_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      requester_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      start_date DATE NOT NULL,
      end_date DATE NULL,
      notes TEXT NULL,
      status VARCHAR(20) NOT NULL DEFAULT 'REQUESTED'
        CHECK (status IN ('REQUESTED', 'APPROVED', 'ACTIVE', 'COMPLETED', 'CANCELLED')),
      version BIGINT NOT NULL DEFAULT 0,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE INDEX idx_foster_req_parties ON foster_requests (foster_user_id, requester_id, status);

    CREATE UNIQUE INDEX idx_foster_req_one_active
      ON foster_requests (animal_id, foster_user_id)
      WHERE status IN ('REQUESTED', 'APPROVED', 'ACTIVE');

    CREATE UNIQUE INDEX idx_foster_one_active_animal
      ON foster_requests (animal_id)
      WHERE status IN ('APPROVED', 'ACTIVE');
  `);
}

export async function down(knex) {
  await knex.raw(`
    DROP INDEX IF EXISTS idx_foster_one_active_animal;
    DROP INDEX IF EXISTS idx_foster_req_one_active;
    DROP INDEX IF EXISTS idx_foster_req_parties;
    DROP TABLE IF EXISTS foster_requests CASCADE;
    DROP INDEX IF EXISTS idx_foster_status_species;
    DROP INDEX IF EXISTS idx_foster_loc;
    DROP TABLE IF EXISTS foster_profiles CASCADE;
  `);
}
