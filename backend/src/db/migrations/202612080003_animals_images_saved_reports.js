export async function up(knex) {
  await knex.raw(`
    CREATE TABLE animals (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      name VARCHAR(100) NULL,
      species VARCHAR(20) NOT NULL
        CHECK (species IN ('DOG', 'CAT', 'OTHER', 'UNKNOWN')),
      breed VARCHAR(100) NOT NULL DEFAULT 'Unknown',
      age_months INTEGER NULL
        CHECK (age_months IS NULL OR (age_months >= 0 AND age_months <= 360)),
      gender VARCHAR(20) NOT NULL DEFAULT 'UNKNOWN'
        CHECK (gender IN ('MALE', 'FEMALE', 'UNKNOWN')),
      size VARCHAR(20) NOT NULL DEFAULT 'UNKNOWN'
        CHECK (size IN ('SMALL', 'MEDIUM', 'LARGE', 'UNKNOWN')),
      color VARCHAR(60) NOT NULL DEFAULT 'Unknown',
      description TEXT NOT NULL,
      health_status VARCHAR(80) NOT NULL DEFAULT 'Unknown',
      vaccinated VARCHAR(20) NOT NULL DEFAULT 'UNKNOWN'
        CHECK (vaccinated IN ('YES', 'NO', 'UNKNOWN')),
      dewormed VARCHAR(20) NOT NULL DEFAULT 'UNKNOWN'
        CHECK (dewormed IN ('YES', 'NO', 'UNKNOWN')),
      sterilized VARCHAR(20) NOT NULL DEFAULT 'UNKNOWN'
        CHECK (sterilized IN ('YES', 'NO', 'UNKNOWN')),
      temperament JSONB NOT NULL DEFAULT '[]'::jsonb,
      activity_level VARCHAR(20) NOT NULL DEFAULT 'UNKNOWN'
        CHECK (activity_level IN ('LOW', 'MODERATE', 'HIGH', 'UNKNOWN')),
      good_with_dogs VARCHAR(20) NOT NULL DEFAULT 'UNKNOWN'
        CHECK (good_with_dogs IN ('YES', 'NO', 'UNKNOWN')),
      good_with_cats VARCHAR(20) NOT NULL DEFAULT 'UNKNOWN'
        CHECK (good_with_cats IN ('YES', 'NO', 'UNKNOWN')),
      good_with_kids VARCHAR(20) NOT NULL DEFAULT 'UNKNOWN'
        CHECK (good_with_kids IN ('YES', 'NO', 'UNKNOWN')),
      exact_location GEOGRAPHY(Point, 4326) NOT NULL,
      public_location GEOGRAPHY(Point, 4326) NOT NULL,
      area_label VARCHAR(160) NOT NULL,
      listing_type VARCHAR(30) NOT NULL
        CHECK (listing_type IN ('ADOPTION', 'RESCUE', 'FOSTER', 'LOST', 'FOUND')),
      status VARCHAR(30) NOT NULL DEFAULT 'AVAILABLE'
        CHECK (status IN (
          'AVAILABLE', 'PENDING', 'ADOPTED', 'FOSTERED',
          'RESCUED', 'REUNITED', 'CLOSED', 'ARCHIVED', 'REMOVED'
        )),
      created_by UUID NOT NULL REFERENCES users(id),
      version BIGINT NOT NULL DEFAULT 0,
      archived_at TIMESTAMPTZ NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE INDEX idx_animals_exact_loc ON animals USING GIST (exact_location);
    CREATE INDEX idx_animals_public_loc ON animals USING GIST (public_location);
    CREATE INDEX idx_animals_discovery ON animals (listing_type, status, species, created_at DESC);
    CREATE INDEX idx_animals_created_by ON animals (created_by);

    CREATE TABLE animal_images (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      animal_id UUID NOT NULL REFERENCES animals(id) ON DELETE CASCADE,
      object_key TEXT NOT NULL,
      image_url TEXT NOT NULL,
      is_primary BOOLEAN NOT NULL DEFAULT FALSE,
      ai_species_suggestion VARCHAR(20) NULL,
      ai_confidence DOUBLE PRECISION NULL,
      quality_acceptable BOOLEAN NULL,
      quality_message VARCHAR(255) NULL,
      uploaded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE INDEX idx_animal_images_animal ON animal_images (animal_id);
    CREATE UNIQUE INDEX idx_animal_images_primary
      ON animal_images (animal_id)
      WHERE is_primary = TRUE;

    CREATE TABLE saved_animals (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      animal_id UUID NOT NULL REFERENCES animals(id) ON DELETE CASCADE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE (user_id, animal_id)
    );

    CREATE INDEX idx_saved_animals_user ON saved_animals (user_id, created_at DESC);

    CREATE TABLE reports (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      reporter_id UUID NOT NULL REFERENCES users(id),
      target_type VARCHAR(20) NOT NULL
        CHECK (target_type IN ('LISTING', 'USER', 'MESSAGE')),
      reported_user_id UUID NULL REFERENCES users(id),
      animal_id UUID NULL REFERENCES animals(id) ON DELETE SET NULL,
      reason VARCHAR(80) NOT NULL,
      description TEXT NULL,
      status VARCHAR(20) NOT NULL DEFAULT 'OPEN'
        CHECK (status IN ('OPEN', 'UNDER_REVIEW', 'ACTION_TAKEN', 'DISMISSED')),
      reviewed_by UUID NULL REFERENCES users(id),
      reviewed_at TIMESTAMPTZ NULL,
      resolution_notes TEXT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE INDEX idx_reports_status ON reports (status, created_at DESC);
    CREATE UNIQUE INDEX idx_reports_unique_open_listing
      ON reports (reporter_id, animal_id)
      WHERE target_type = 'LISTING' AND status = 'OPEN';
  `);
}

export async function down(knex) {
  await knex.raw(`
    DROP TABLE IF EXISTS reports;
    DROP TABLE IF EXISTS saved_animals;
    DROP TABLE IF EXISTS animal_images;
    DROP TABLE IF EXISTS animals;
  `);
}
