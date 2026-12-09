export async function up(knex) {
  await knex.raw(`
    CREATE TABLE adopter_preferences (
      user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      preferred_species VARCHAR(16) NOT NULL DEFAULT 'ANY' CHECK (preferred_species IN ('DOG', 'CAT', 'ANY')),
      preferred_size VARCHAR(16) NOT NULL DEFAULT 'ANY' CHECK (preferred_size IN ('SMALL', 'MEDIUM', 'LARGE', 'ANY')),
      min_age_months INTEGER CHECK (min_age_months IS NULL OR min_age_months >= 0),
      max_age_months INTEGER CHECK (max_age_months IS NULL OR max_age_months >= 0),
      living_environment VARCHAR(24) NOT NULL DEFAULT 'ANY' CHECK (living_environment IN ('APARTMENT', 'HOUSE_WITH_YARD', 'FARM', 'ANY')),
      activity_level VARCHAR(16) NOT NULL DEFAULT 'MODERATE' CHECK (activity_level IN ('LOW', 'MODERATE', 'HIGH', 'ANY')),
      has_other_pets BOOLEAN NOT NULL DEFAULT FALSE,
      has_dogs BOOLEAN NOT NULL DEFAULT FALSE,
      has_cats BOOLEAN NOT NULL DEFAULT FALSE,
      has_children BOOLEAN NOT NULL DEFAULT FALSE,
      pet_experience VARCHAR(24) NOT NULL DEFAULT 'FIRST_TIME' CHECK (pet_experience IN ('FIRST_TIME', 'EXPERIENCED', 'ANY')),
      preferred_distance_km INTEGER NOT NULL DEFAULT 25 CHECK (preferred_distance_km BETWEEN 1 AND 500),
      area_label VARCHAR(160),
      location GEOGRAPHY(Point, 4326),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      CHECK (min_age_months IS NULL OR max_age_months IS NULL OR min_age_months <= max_age_months)
    );

    CREATE INDEX idx_adopter_preferences_location ON adopter_preferences USING GIST (location);
  `);
}

export async function down(knex) {
  await knex.raw(`
    DROP INDEX IF EXISTS idx_adopter_preferences_location;
    DROP TABLE IF EXISTS adopter_preferences CASCADE;
  `);
}
