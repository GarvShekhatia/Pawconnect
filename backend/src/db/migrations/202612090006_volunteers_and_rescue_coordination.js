export async function up(knex) {
  await knex.raw(`
    CREATE TABLE organizations (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      name VARCHAR(160) NOT NULL,
      description TEXT NULL,
      contact_email VARCHAR(255) NOT NULL,
      phone VARCHAR(20) NULL,
      website VARCHAR(255) NULL,
      registration_number VARCHAR(100) NULL,
      verification_doc_url TEXT NULL,
      city VARCHAR(100) NOT NULL,
      area_label VARCHAR(160) NULL,
      location GEOGRAPHY(Point, 4326) NULL,
      verification_status VARCHAR(30) NOT NULL DEFAULT 'PENDING'
        CHECK (verification_status IN ('PENDING', 'VERIFIED', 'REJECTED', 'SUSPENDED')),
      verified_by UUID NULL REFERENCES users(id),
      verified_at TIMESTAMPTZ NULL,
      created_by UUID NOT NULL REFERENCES users(id),
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE INDEX idx_organizations_city ON organizations (city, verification_status);

    CREATE TABLE organization_members (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
      user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      member_role VARCHAR(30) NOT NULL
        CHECK (member_role IN ('OWNER', 'ADMIN', 'STAFF', 'VOLUNTEER')),
      status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE'
        CHECK (status IN ('INVITED', 'ACTIVE', 'REMOVED')),
      invited_by UUID NULL REFERENCES users(id),
      joined_at TIMESTAMPTZ NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE (organization_id, user_id)
    );

    CREATE INDEX idx_org_members_user ON organization_members (user_id, status);

    CREATE TABLE volunteer_profiles (
      user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      bio TEXT NULL,
      experience TEXT NULL,
      has_transport BOOLEAN NOT NULL DEFAULT FALSE,
      service_radius_km INTEGER NOT NULL DEFAULT 10
        CHECK (service_radius_km >= 1 AND service_radius_km <= 50),
      location GEOGRAPHY(Point, 4326) NULL,
      is_available BOOLEAN NOT NULL DEFAULT FALSE,
      verification_status VARCHAR(30) NOT NULL DEFAULT 'PENDING'
        CHECK (verification_status IN ('PENDING', 'VERIFIED', 'REJECTED', 'SUSPENDED')),
      verified_by UUID NULL REFERENCES users(id),
      verified_at TIMESTAMPTZ NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE INDEX idx_volunteers_avail ON volunteer_profiles (verification_status, is_available);
    CREATE INDEX idx_volunteers_loc ON volunteer_profiles USING GIST (location);
    CREATE INDEX idx_rescue_volunteer ON rescue_requests (assigned_volunteer_id, status);
  `);
}

export async function down(knex) {
  await knex.raw(`
    DROP INDEX IF EXISTS idx_rescue_volunteer;
    DROP INDEX IF EXISTS idx_volunteers_loc;
    DROP INDEX IF EXISTS idx_volunteers_avail;
    DROP TABLE IF EXISTS volunteer_profiles CASCADE;
    DROP INDEX IF EXISTS idx_org_members_user;
    DROP TABLE IF EXISTS organization_members CASCADE;
    DROP INDEX IF EXISTS idx_organizations_city;
    DROP TABLE IF EXISTS organizations CASCADE;
  `);
}
