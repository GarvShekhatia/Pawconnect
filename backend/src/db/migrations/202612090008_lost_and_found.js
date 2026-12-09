export async function up(knex) {
  await knex.raw(`
    CREATE TABLE lost_found_reports (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      animal_id UUID NOT NULL UNIQUE REFERENCES animals(id) ON DELETE CASCADE,
      reporter_id UUID NOT NULL REFERENCES users(id),
      report_type VARCHAR(10) NOT NULL
        CHECK (report_type IN ('LOST', 'FOUND')),
      event_timestamp TIMESTAMPTZ NOT NULL,
      exact_location GEOGRAPHY(Point, 4326) NOT NULL,
      public_location GEOGRAPHY(Point, 4326) NOT NULL,
      area_label VARCHAR(160) NOT NULL,
      distinguishing_features TEXT NOT NULL,
      additional_observations TEXT NULL,
      status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE'
        CHECK (status IN ('ACTIVE', 'POSSIBLE_MATCH', 'REUNITED', 'CLOSED')),
      reunited_with_report_id UUID NULL REFERENCES lost_found_reports(id),
      reunited_at TIMESTAMPTZ NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE INDEX idx_lf_type_status ON lost_found_reports (report_type, status, event_timestamp DESC);
    CREATE INDEX idx_lf_public_loc ON lost_found_reports USING GIST (public_location);
    CREATE INDEX idx_lf_reporter ON lost_found_reports (reporter_id, created_at DESC);
  `);
}

export async function down(knex) {
  await knex.raw(`
    DROP INDEX IF EXISTS idx_lf_reporter;
    DROP INDEX IF EXISTS idx_lf_public_loc;
    DROP INDEX IF EXISTS idx_lf_type_status;
    DROP TABLE IF EXISTS lost_found_reports CASCADE;
  `);
}
