import { query, withTransaction } from '../config/db.js';

export function createAdminRepository(db = { query, withTransaction }) {
  return {
    async getDashboardCounts() {
      const res = await db.query(`
        SELECT
          (SELECT COUNT(*)::int FROM users) AS total_users,
          (SELECT COUNT(*)::int FROM users WHERE account_status = 'SUSPENDED') AS suspended_users,
          (SELECT COUNT(*)::int FROM animals WHERE status NOT IN ('ARCHIVED', 'REMOVED')) AS total_listings,
          (SELECT COUNT(*)::int FROM animals WHERE listing_type = 'ADOPTION' AND status = 'AVAILABLE') AS active_adoption_listings,
          (SELECT COUNT(*)::int FROM rescue_requests WHERE status IN ('OPEN', 'ASSIGNED', 'ACCEPTED', 'IN_PROGRESS')) AS active_rescue_requests,
          (SELECT COUNT(*)::int FROM animals WHERE status = 'ADOPTED') AS completed_adoptions,
          (SELECT COUNT(*)::int FROM reports WHERE status = 'OPEN') AS open_reports
      `);
      return res.rows[0];
    },

    async listUsers({ role, accountStatus, q, page = 1, limit = 20 } = {}) {
      const params = [];
      const clauses = [];

      if (role) {
        params.push(role);
        if (role === 'VOLUNTEER') {
          clauses.push(`(u.role = $${params.length} OR vp.verification_status = 'VERIFIED')`);
        } else {
          clauses.push(`u.role = $${params.length}`);
        }
      }
      if (accountStatus) {
        params.push(accountStatus);
        clauses.push(`u.account_status = $${params.length}`);
      }
      if (q) {
        params.push(`%${q}%`);
        clauses.push(`(u.full_name ILIKE $${params.length} OR u.email ILIKE $${params.length})`);
      }

      const whereSql = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
      const safeLimit = Math.min(Math.max(Number(limit), 1), 50);
      const safePage = Math.max(Number(page), 1);
      const offset = (safePage - 1) * safeLimit;

      const countRes = await db.query(
        `SELECT COUNT(*)::int AS total
         FROM users u
         LEFT JOIN volunteer_profiles vp ON vp.user_id = u.id
         ${whereSql}`,
        params
      );
      const total = countRes.rows[0]?.total || 0;

      const rowsRes = await db.query(
        `SELECT u.id, u.full_name, u.email, u.city, u.role, u.verification_status,
                u.is_email_verified, u.account_status, u.suspended_reason, u.suspended_at, u.created_at,
                vp.verification_status AS volunteer_status
         FROM users u
         LEFT JOIN volunteer_profiles vp ON vp.user_id = u.id
         ${whereSql}
         ORDER BY u.created_at DESC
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

    async suspendUserWithAudit({ userId, reason, actorId, ipAddress }) {
      return db.withTransaction(async (client) => {
        const res = await client.query(
          `UPDATE users
           SET account_status = 'SUSPENDED',
               suspended_reason = $2,
               suspended_at = NOW(),
               token_version = token_version + 1,
               updated_at = NOW()
           WHERE id = $1
           RETURNING id, full_name, email, role, account_status, suspended_reason, suspended_at`,
          [userId, reason]
        );
        const user = res.rows[0] || null;
        if (!user) return null;

        await client.query(
          `UPDATE refresh_tokens SET revoked_at = NOW() WHERE user_id = $1 AND revoked_at IS NULL`,
          [userId]
        );

        await client.query(
          `INSERT INTO audit_logs (actor_id, action, target_type, target_id, details, ip_address)
           VALUES ($1, 'USER_SUSPEND', 'USER', $2, $3::jsonb, $4)`,
          [actorId, userId, JSON.stringify({ reason }), ipAddress || null]
        );

        return user;
      });
    },

    async unsuspendUserWithAudit({ userId, actorId, ipAddress }) {
      return db.withTransaction(async (client) => {
        const res = await client.query(
          `UPDATE users
           SET account_status = 'ACTIVE',
               suspended_reason = NULL,
               suspended_at = NULL,
               updated_at = NOW()
           WHERE id = $1
           RETURNING id, full_name, email, role, account_status, suspended_reason, suspended_at`,
          [userId]
        );
        const user = res.rows[0] || null;
        if (!user) return null;

        await client.query(
          `INSERT INTO audit_logs (actor_id, action, target_type, target_id, details, ip_address)
           VALUES ($1, 'USER_UNSUSPEND', 'USER', $2, '{}'::jsonb, $3)`,
          [actorId, userId, ipAddress || null]
        );

        return user;
      });
    },

    async listReports({ status, page = 1, limit = 20 } = {}) {
      const params = [];
      const clauses = [];
      if (status) {
        params.push(status);
        clauses.push(`r.status = $${params.length}`);
      }
      const whereSql = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
      const safeLimit = Math.min(Math.max(Number(limit), 1), 50);
      const safePage = Math.max(Number(page), 1);
      const offset = (safePage - 1) * safeLimit;

      const countRes = await db.query(
        `SELECT COUNT(*)::int AS total FROM reports r ${whereSql}`,
        params
      );
      const total = countRes.rows[0]?.total || 0;

      const rowsRes = await db.query(
        `SELECT r.id, r.reporter_id, r.target_type, r.reported_user_id, r.animal_id,
                r.reason, r.description, r.status, r.reviewed_by, r.reviewed_at,
                r.resolution_notes, r.created_at,
                rep.full_name AS reporter_name, rep.email AS reporter_email,
                a.name AS animal_name, a.species AS animal_species,
                a.listing_type AS animal_listing_type, a.status AS animal_status
         FROM reports r
         JOIN users rep ON rep.id = r.reporter_id
         LEFT JOIN animals a ON a.id = r.animal_id
         ${whereSql}
         ORDER BY r.created_at DESC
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

    async resolveReportWithAudit({ reportId, status, resolutionNotes, actorId, ipAddress }) {
      return db.withTransaction(async (client) => {
        const res = await client.query(
          `UPDATE reports
           SET status = $2,
               resolution_notes = $3,
               reviewed_by = $4,
               reviewed_at = NOW()
           WHERE id = $1
           RETURNING id, reporter_id, target_type, reported_user_id, animal_id,
                     reason, description, status, reviewed_by, reviewed_at, resolution_notes, created_at`,
          [reportId, status, resolutionNotes || null, actorId]
        );
        const report = res.rows[0] || null;
        if (!report) return null;

        await client.query(
          `INSERT INTO audit_logs (actor_id, action, target_type, target_id, details, ip_address)
           VALUES ($1, 'REPORT_RESOLVE', 'REPORT', $2, $3::jsonb, $4)`,
          [actorId, reportId, JSON.stringify({ status, resolutionNotes: resolutionNotes || null }), ipAddress || null]
        );

        return report;
      });
    },

    async removeListingWithAudit({ animalId, reason, actorId, ipAddress }) {
      return db.withTransaction(async (client) => {
        const res = await client.query(
          `UPDATE animals
           SET status = 'REMOVED',
               version = version + 1,
               updated_at = NOW()
           WHERE id = $1
           RETURNING id, name, species, listing_type, status, created_by`,
          [animalId]
        );
        const animal = res.rows[0] || null;
        if (!animal) return null;

        await client.query(
          `UPDATE lost_found_reports
           SET status = 'CLOSED',
               updated_at = NOW()
           WHERE animal_id = $1 AND status IN ('ACTIVE', 'POSSIBLE_MATCH')`,
          [animalId]
        );

        await client.query(
          `UPDATE reports
           SET status = 'ACTION_TAKEN',
               reviewed_by = $2,
               reviewed_at = NOW(),
               resolution_notes = COALESCE(resolution_notes, $3)
           WHERE animal_id = $1 AND status = 'OPEN'`,
          [animalId, actorId, reason || 'Listing removed by administrator']
        );

        await client.query(
          `INSERT INTO audit_logs (actor_id, action, target_type, target_id, details, ip_address)
           VALUES ($1, 'LISTING_REMOVE', 'ANIMAL', $2, $3::jsonb, $4)`,
          [actorId, animalId, JSON.stringify({ reason: reason || 'Removed by admin' }), ipAddress || null]
        );

        return animal;
      });
    },

    async listAuditLogs({ action, targetType, page = 1, limit = 25 } = {}) {
      const params = [];
      const clauses = [];

      if (action) {
        params.push(action);
        clauses.push(`al.action = $${params.length}`);
      }
      if (targetType) {
        params.push(targetType);
        clauses.push(`al.target_type = $${params.length}`);
      }

      const whereSql = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
      const safeLimit = Math.min(Math.max(Number(limit), 1), 50);
      const safePage = Math.max(Number(page), 1);
      const offset = (safePage - 1) * safeLimit;

      const countRes = await db.query(
        `SELECT COUNT(*)::int AS total FROM audit_logs al ${whereSql}`,
        params
      );
      const total = countRes.rows[0]?.total || 0;

      const rowsRes = await db.query(
        `SELECT al.id, al.actor_id, al.action, al.target_type, al.target_id,
                al.details, al.ip_address, al.created_at,
                u.full_name AS actor_name, u.email AS actor_email
         FROM audit_logs al
         JOIN users u ON u.id = al.actor_id
         ${whereSql}
         ORDER BY al.created_at DESC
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

    async getAnalytics() {
      const [
        summaryRes,
        usersByRoleRes,
        listingsBySpeciesRes,
        listingsByStatusRes,
        adoptionsByStatusRes,
        rescuesByStatusRes,
        lostFoundByStatusRes,
        embeddingsByModelRes,
        dailyActivityRes,
        topCitiesRes,
      ] = await Promise.all([
        db.query(`
          SELECT
            (SELECT COUNT(*)::int FROM users) AS total_users,
            (SELECT COUNT(*)::int FROM users WHERE created_at >= NOW() - INTERVAL '30 days') AS users_last_30d,
            (SELECT COUNT(*)::int FROM animals WHERE status NOT IN ('ARCHIVED', 'REMOVED')) AS total_animals,
            (SELECT COUNT(*)::int FROM animals WHERE created_at >= NOW() - INTERVAL '30 days') AS animals_last_30d,
            (SELECT COUNT(*)::int FROM adoption_applications) AS total_applications,
            (SELECT COUNT(*)::int FROM adoption_applications WHERE status = 'COMPLETED') AS completed_adoptions,
            (SELECT COUNT(*)::int FROM rescue_requests) AS total_rescues,
            (SELECT COUNT(*)::int FROM rescue_requests WHERE status IN ('RESCUED', 'CLOSED')) AS resolved_rescues,
            (SELECT COUNT(*)::int FROM foster_requests) AS total_foster_assignments,
            (SELECT COUNT(*)::int FROM foster_requests WHERE status = 'ACTIVE') AS active_fosters,
            (SELECT COUNT(*)::int FROM lost_found_reports WHERE status = 'REUNITED') AS reunited_lost_found,
            (SELECT COUNT(*)::int FROM organizations WHERE verification_status = 'VERIFIED') AS verified_organizations,
            (SELECT COUNT(*)::int FROM volunteer_profiles WHERE verification_status = 'VERIFIED') AS verified_volunteers,
            (SELECT COUNT(*)::int FROM adopter_preferences) AS saved_adopter_preferences,
            (SELECT COUNT(*)::int FROM medical_records) AS total_medical_records
        `),
        db.query(`SELECT role, COUNT(*)::int AS count FROM users GROUP BY role ORDER BY count DESC`),
        db.query(`SELECT species, COUNT(*)::int AS count FROM animals WHERE status NOT IN ('ARCHIVED', 'REMOVED') GROUP BY species ORDER BY count DESC`),
        db.query(`SELECT status, COUNT(*)::int AS count FROM animals GROUP BY status ORDER BY count DESC`),
        db.query(`SELECT status, COUNT(*)::int AS count FROM adoption_applications GROUP BY status ORDER BY count DESC`),
        db.query(`SELECT status, COUNT(*)::int AS count FROM rescue_requests GROUP BY status ORDER BY count DESC`),
        db.query(`SELECT report_type, status, COUNT(*)::int AS count FROM lost_found_reports GROUP BY report_type, status ORDER BY count DESC`),
        db.query(`SELECT embedding_model, embedding_version, COUNT(*)::int AS count FROM animal_embeddings GROUP BY embedding_model, embedding_version ORDER BY count DESC`),
        db.query(`
          SELECT TO_CHAR(day_series::date, 'YYYY-MM-DD') AS date,
                 COALESCE(a.cnt, 0)::int AS new_listings,
                 COALESCE(app.cnt, 0)::int AS adoption_applications
          FROM generate_series((CURRENT_DATE - INTERVAL '13 days')::date, CURRENT_DATE::date, INTERVAL '1 day') AS day_series
          LEFT JOIN (
            SELECT created_at::date AS d, COUNT(*)::int AS cnt FROM animals GROUP BY created_at::date
          ) a ON a.d = day_series::date
          LEFT JOIN (
            SELECT created_at::date AS d, COUNT(*)::int AS cnt FROM adoption_applications GROUP BY created_at::date
          ) app ON app.d = day_series::date
          ORDER BY date ASC
        `),
        db.query(`
          SELECT COALESCE(NULLIF(TRIM(area_label), ''), 'Unspecified') AS area, COUNT(*)::int AS count
          FROM animals
          WHERE status NOT IN ('ARCHIVED', 'REMOVED')
          GROUP BY area
          ORDER BY count DESC
          LIMIT 6
        `),
      ]);

      return {
        summary: summaryRes.rows[0],
        usersByRole: usersByRoleRes.rows,
        listingsBySpecies: listingsBySpeciesRes.rows,
        listingsByStatus: listingsByStatusRes.rows,
        adoptionsByStatus: adoptionsByStatusRes.rows,
        rescuesByStatus: rescuesByStatusRes.rows,
        lostFoundByStatus: lostFoundByStatusRes.rows,
        embeddingsByModel: embeddingsByModelRes.rows,
        dailyActivity: dailyActivityRes.rows,
        topAreas: topCitiesRes.rows,
      };
    },
  };
}

export const defaultAdminRepository = createAdminRepository();
