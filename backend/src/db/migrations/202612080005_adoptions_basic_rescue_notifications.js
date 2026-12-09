export async function up(knex) {
  await knex.raw(`
    CREATE TABLE adoption_applications (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      animal_id UUID NOT NULL REFERENCES animals(id) ON DELETE CASCADE,
      applicant_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      reason TEXT NOT NULL,
      pet_experience TEXT NOT NULL,
      housing_type VARCHAR(50) NOT NULL,
      has_pet_permission BOOLEAN NOT NULL,
      primary_caregiver VARCHAR(120) NOT NULL,
      has_other_pets BOOLEAN NOT NULL,
      other_pets_details TEXT NULL,
      daily_time_commitment VARCHAR(120) NOT NULL,
      financially_prepared BOOLEAN NOT NULL,
      willing_vet_care BOOLEAN NOT NULL,
      status VARCHAR(30) NOT NULL DEFAULT 'PENDING'
        CHECK (status IN (
          'PENDING', 'UNDER_REVIEW', 'SHORTLISTED',
          'ACCEPTED', 'REJECTED', 'WITHDRAWN', 'COMPLETED'
        )),
      reviewer_notes TEXT NULL,
      reviewed_by UUID NULL REFERENCES users(id),
      reviewed_at TIMESTAMPTZ NULL,
      completed_at TIMESTAMPTZ NULL,
      version BIGINT NOT NULL DEFAULT 0,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE INDEX idx_adoptions_animal_status ON adoption_applications (animal_id, status);
    CREATE INDEX idx_adoptions_applicant ON adoption_applications (applicant_id, created_at DESC);

    CREATE UNIQUE INDEX idx_adoptions_one_active_per_user
      ON adoption_applications (animal_id, applicant_id)
      WHERE status IN ('PENDING', 'UNDER_REVIEW', 'SHORTLISTED', 'ACCEPTED');

    CREATE UNIQUE INDEX idx_adoptions_one_completed_per_animal
      ON adoption_applications (animal_id)
      WHERE status = 'COMPLETED';

    CREATE TABLE rescue_requests (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      animal_id UUID NOT NULL REFERENCES animals(id) ON DELETE CASCADE,
      reporter_id UUID NOT NULL REFERENCES users(id),
      species VARCHAR(20) NOT NULL
        CHECK (species IN ('DOG', 'CAT', 'OTHER', 'UNKNOWN')),
      animal_count INTEGER NOT NULL DEFAULT 1
        CHECK (animal_count >= 1 AND animal_count <= 50),
      emergency_type VARCHAR(80) NOT NULL,
      description TEXT NOT NULL,
      urgency VARCHAR(20) NOT NULL
        CHECK (urgency IN ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL')),
      exact_location GEOGRAPHY(Point, 4326) NOT NULL,
      public_location GEOGRAPHY(Point, 4326) NOT NULL,
      area_label VARCHAR(160) NOT NULL,
      status VARCHAR(30) NOT NULL DEFAULT 'OPEN'
        CHECK (status IN (
          'OPEN', 'ASSIGNED', 'ACCEPTED',
          'IN_PROGRESS', 'RESCUED', 'CLOSED', 'CANCELLED'
        )),
      assigned_volunteer_id UUID NULL REFERENCES users(id),
      completion_notes TEXT NULL,
      completed_at TIMESTAMPTZ NULL,
      version BIGINT NOT NULL DEFAULT 0,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE INDEX idx_rescue_exact_loc ON rescue_requests USING GIST (exact_location);
    CREATE INDEX idx_rescue_public_loc ON rescue_requests USING GIST (public_location);
    CREATE INDEX idx_rescue_status_urgency ON rescue_requests (status, urgency, created_at DESC);
    CREATE INDEX idx_rescue_reporter ON rescue_requests (reporter_id, created_at DESC);

    CREATE TABLE rescue_updates (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      rescue_request_id UUID NOT NULL REFERENCES rescue_requests(id) ON DELETE CASCADE,
      actor_id UUID NOT NULL REFERENCES users(id),
      from_status VARCHAR(30) NULL,
      to_status VARCHAR(30) NOT NULL,
      note TEXT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE INDEX idx_rescue_updates_request ON rescue_updates (rescue_request_id, created_at ASC);

    CREATE TABLE notifications (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title VARCHAR(160) NOT NULL,
      message TEXT NOT NULL,
      notification_type VARCHAR(50) NOT NULL,
      related_entity_type VARCHAR(40) NULL,
      related_entity_id UUID NULL,
      is_read BOOLEAN NOT NULL DEFAULT FALSE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE INDEX idx_notif_user_read ON notifications (user_id, is_read, created_at DESC);
  `);
}

export async function down(knex) {
  await knex.raw(`
    DROP TABLE IF EXISTS notifications;
    DROP TABLE IF EXISTS rescue_updates;
    DROP TABLE IF EXISTS rescue_requests;
    DROP TABLE IF EXISTS adoption_applications;
  `);
}
