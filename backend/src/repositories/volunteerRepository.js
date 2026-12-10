import { query, withTransaction } from '../config/db.js';

export function createVolunteerRepository(db = { query, withTransaction }) {
  return {
    async upsertApplication({
      userId,
      bio,
      experience,
      hasTransport,
      serviceRadiusKm,
      latitude,
      longitude,
    }) {
      const hasCoords =
        typeof latitude === 'number' &&
        Number.isFinite(latitude) &&
        typeof longitude === 'number' &&
        Number.isFinite(longitude);

      await db.query(
        `INSERT INTO volunteer_profiles (
           user_id, bio, experience, has_transport, service_radius_km, location,
           is_available, verification_status
         )
         VALUES (
           $1, $2, $3, $4, $5,
           CASE WHEN $6::double precision IS NOT NULL AND $7::double precision IS NOT NULL
             THEN ST_SetSRID(ST_MakePoint($7, $6), 4326)::geography
             ELSE NULL
           END,
           FALSE, 'PENDING'
         )
         ON CONFLICT (user_id) DO UPDATE SET
           bio = EXCLUDED.bio,
           experience = EXCLUDED.experience,
           has_transport = EXCLUDED.has_transport,
           service_radius_km = EXCLUDED.service_radius_km,
           location = COALESCE(EXCLUDED.location, volunteer_profiles.location),
           verification_status = CASE
             WHEN volunteer_profiles.verification_status = 'REJECTED' THEN 'PENDING'
             ELSE volunteer_profiles.verification_status
           END,
           updated_at = NOW()`,
        [
          userId,
          bio || null,
          experience || null,
          Boolean(hasTransport),
          serviceRadiusKm ?? 10,
          hasCoords ? latitude : null,
          hasCoords ? longitude : null,
        ]
      );

      return this.findByUserId(userId);
    },

    async findByUserId(userId) {
      const res = await db.query(
        `SELECT
           vp.user_id, vp.bio, vp.experience, vp.has_transport, vp.service_radius_km,
           ST_Y(vp.location::geometry) AS base_latitude,
           ST_X(vp.location::geometry) AS base_longitude,
           vp.is_available, vp.verification_status, vp.verified_by, vp.verified_at,
           vp.created_at, vp.updated_at,
           u.full_name, u.city, u.role
         FROM volunteer_profiles vp
         JOIN users u ON u.id = vp.user_id
         WHERE vp.user_id = $1`,
        [userId]
      );
      return res.rows[0] || null;
    },

    async findAssignmentsForVolunteer(userId) {
      const res = await db.query(
        `SELECT
           rr.id, rr.animal_id, rr.species, rr.animal_count, rr.emergency_type,
           rr.description, rr.urgency, rr.area_label, rr.status,
           ST_Y(rr.public_location::geometry) AS public_latitude,
           ST_X(rr.public_location::geometry) AS public_longitude,
           CASE WHEN rr.status IN ('ACCEPTED', 'IN_PROGRESS', 'RESCUED', 'CLOSED')
             THEN ST_Y(rr.exact_location::geometry) ELSE NULL END AS exact_latitude,
           CASE WHEN rr.status IN ('ACCEPTED', 'IN_PROGRESS', 'RESCUED', 'CLOSED')
             THEN ST_X(rr.exact_location::geometry) ELSE NULL END AS exact_longitude,
           rr.created_at, rr.updated_at
         FROM rescue_requests rr
         WHERE rr.assigned_volunteer_id = $1
         ORDER BY
           CASE rr.status
             WHEN 'ASSIGNED' THEN 1
             WHEN 'ACCEPTED' THEN 2
             WHEN 'IN_PROGRESS' THEN 3
             ELSE 4
           END ASC,
           rr.updated_at DESC`,
        [userId]
      );
      return res.rows;
    },

    async updateAvailability(userId, { isAvailable, serviceRadiusKm, latitude, longitude }) {
      const hasCoords =
        typeof latitude === 'number' &&
        Number.isFinite(latitude) &&
        typeof longitude === 'number' &&
        Number.isFinite(longitude);

      const res = await db.query(
        `UPDATE volunteer_profiles
         SET is_available = COALESCE($2, is_available),
             service_radius_km = COALESCE($3, service_radius_km),
             location = CASE
               WHEN $4::double precision IS NOT NULL AND $5::double precision IS NOT NULL
               THEN ST_SetSRID(ST_MakePoint($5, $4), 4326)::geography
               ELSE location
             END,
             updated_at = NOW()
         WHERE user_id = $1 AND verification_status = 'VERIFIED'
         RETURNING user_id`,
        [
          userId,
          typeof isAvailable === 'boolean' ? isAvailable : null,
          serviceRadiusKm ?? null,
          hasCoords ? latitude : null,
          hasCoords ? longitude : null,
        ]
      );
      if (!res.rows[0]) return null;
      return this.findByUserId(userId);
    },

    async findVerifiedVolunteers({ onlyAvailable = false } = {}) {
      const availClause = onlyAvailable ? 'AND vp.is_available = TRUE' : '';
      const res = await db.query(
        `SELECT
           vp.user_id, u.full_name, u.city, vp.has_transport,
           vp.service_radius_km, vp.is_available, vp.verified_at
         FROM volunteer_profiles vp
         JOIN users u ON u.id = vp.user_id
         WHERE vp.verification_status = 'VERIFIED'
           AND u.account_status = 'ACTIVE'
           ${availClause}
         ORDER BY vp.is_available DESC, u.full_name ASC`
      );
      return res.rows;
    },

    async findNearbyAvailableVolunteers({ latitude, longitude, excludeUserId }) {
      const res = await db.query(
        `SELECT vp.user_id, u.full_name
         FROM volunteer_profiles vp
         JOIN users u ON u.id = vp.user_id
         WHERE vp.verification_status = 'VERIFIED'
           AND vp.is_available = TRUE
           AND vp.location IS NOT NULL
           AND u.account_status = 'ACTIVE'
           AND vp.user_id <> $3
           AND ST_DWithin(
             vp.location,
             ST_SetSRID(ST_MakePoint($2, $1), 4326)::geography,
             vp.service_radius_km * 1000
           )`,
        [latitude, longitude, excludeUserId]
      );
      return res.rows;
    },

    async isVerifiedVolunteer(userId) {
      const res = await db.query(
        `SELECT 1 FROM volunteer_profiles
         WHERE user_id = $1 AND verification_status = 'VERIFIED'`,
        [userId]
      );
      return Boolean(res.rows[0]);
    },

    async isVerifiedOrgStaff(userId) {
      const res = await db.query(
        `SELECT 1
         FROM organization_members om
         JOIN organizations o ON o.id = om.organization_id
         WHERE om.user_id = $1
           AND om.status = 'ACTIVE'
           AND om.member_role IN ('OWNER', 'ADMIN', 'STAFF')
           AND o.verification_status = 'VERIFIED'
         LIMIT 1`,
        [userId]
      );
      return Boolean(res.rows[0]);
    },

    async listApplications({ verificationStatus, page = 1, limit = 20 } = {}) {
      const params = [];
      const clauses = [];
      if (verificationStatus) {
        params.push(verificationStatus);
        clauses.push(`vp.verification_status = $${params.length}`);
      }
      const whereSql = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
      const safeLimit = Math.min(Math.max(Number(limit), 1), 50);
      const safePage = Math.max(Number(page), 1);
      const offset = (safePage - 1) * safeLimit;

      const countRes = await db.query(
        `SELECT COUNT(*)::int AS total FROM volunteer_profiles vp ${whereSql}`,
        params
      );
      const total = countRes.rows[0]?.total || 0;

      const rowsRes = await db.query(
        `SELECT
           vp.user_id, vp.bio, vp.experience, vp.has_transport, vp.service_radius_km,
           vp.is_available, vp.verification_status, vp.verified_at, vp.created_at,
           u.full_name, u.email, u.city
         FROM volunteer_profiles vp
         JOIN users u ON u.id = vp.user_id
         ${whereSql}
         ORDER BY
           CASE vp.verification_status WHEN 'PENDING' THEN 1 ELSE 2 END ASC,
           vp.created_at DESC
         LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, safeLimit, offset]
      );

      return {
        items: rowsRes.rows,
        pagination: {
          page: safePage,
          limit: safeLimit,
          total,
          totalPages: Math.max(1, Math.ceil(total / safeLimit)),
        },
      };
    },

    async verifyVolunteerWithAudit({ userId, verificationStatus, actorId, note, ipAddress }) {
      return db.withTransaction(async (client) => {
        const res = await client.query(
          `UPDATE volunteer_profiles
           SET verification_status = $2::varchar,
               is_available = CASE WHEN $2::varchar = 'VERIFIED' THEN is_available ELSE FALSE END,
               verified_by = $3,
               verified_at = NOW(),
               updated_at = NOW()
           WHERE user_id = $1
           RETURNING user_id, verification_status, verified_at`,
          [userId, verificationStatus, actorId]
        );
        const updated = res.rows[0];
        if (!updated) return null;

        await client.query(
          `UPDATE users
           SET verification_status = CASE
                 WHEN $2::varchar IN ('VERIFIED', 'REJECTED') THEN $2::varchar
                 ELSE verification_status
               END,
               role = CASE
                 WHEN $2::varchar = 'VERIFIED' AND role = 'USER' THEN 'VOLUNTEER'
                 WHEN $2::varchar = 'REJECTED' AND role = 'VOLUNTEER' THEN 'USER'
                 ELSE role
               END,
               updated_at = NOW()
           WHERE id = $1`,
          [userId, verificationStatus]
        );

        await client.query(
          `INSERT INTO audit_logs (actor_id, action, target_type, target_id, details, ip_address)
           VALUES ($1, $2, 'VOLUNTEER_PROFILE', $3, $4::jsonb, $5)`,
          [
            actorId,
            verificationStatus === 'VERIFIED' ? 'VOLUNTEER_VERIFY' : 'VOLUNTEER_UPDATE',
            userId,
            JSON.stringify({ verificationStatus, note: note || null }),
            ipAddress || null,
          ]
        );

        return updated;
      });
    },
  };
}

export const defaultVolunteerRepository = createVolunteerRepository();
