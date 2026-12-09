import { query, withTransaction } from '../config/db.js';

export function createFosterRepository(db = { query, withTransaction }) {
  return {
    async upsertProfile({
      userId,
      preferredSpecies,
      availableFrom,
      availableUntil,
      availableSpace,
      capacity,
      exactLatitude,
      exactLongitude,
      publicLatitude,
      publicLongitude,
      areaLabel,
      experience,
      additionalInfo,
      status,
    }) {
      await db.query(
        `INSERT INTO foster_profiles (
           user_id, preferred_species, available_from, available_until, available_space,
           capacity, exact_location, public_location, area_label, experience, additional_info, status
         )
         VALUES (
           $1, $2, $3::date, $4::date, $5, $6,
           ST_SetSRID(ST_MakePoint($8, $7), 4326)::geography,
           ST_SetSRID(ST_MakePoint($10, $9), 4326)::geography,
           $11, $12, $13, $14
         )
         ON CONFLICT (user_id) DO UPDATE SET
           preferred_species = EXCLUDED.preferred_species,
           available_from = EXCLUDED.available_from,
           available_until = EXCLUDED.available_until,
           available_space = EXCLUDED.available_space,
           capacity = EXCLUDED.capacity,
           exact_location = EXCLUDED.exact_location,
           public_location = EXCLUDED.public_location,
           area_label = EXCLUDED.area_label,
           experience = EXCLUDED.experience,
           additional_info = EXCLUDED.additional_info,
           status = EXCLUDED.status,
           updated_at = NOW()`,
        [
          userId,
          preferredSpecies,
          availableFrom,
          availableUntil || null,
          availableSpace,
          capacity,
          exactLatitude,
          exactLongitude,
          publicLatitude,
          publicLongitude,
          areaLabel,
          experience || null,
          additionalInfo || null,
          status || 'AVAILABLE',
        ]
      );

      return this.findProfileByUserId(userId, true);
    },

    async findProfileByUserId(userId, includeExact = false) {
      const exactCols = includeExact
        ? `ST_Y(fp.exact_location::geometry) AS exact_latitude, ST_X(fp.exact_location::geometry) AS exact_longitude,`
        : '';

      const res = await db.query(
        `SELECT
           fp.id, fp.user_id, fp.preferred_species, fp.available_from, fp.available_until,
           fp.available_space, fp.capacity, fp.area_label, fp.experience, fp.additional_info, fp.status,
           ST_Y(fp.public_location::geometry) AS public_latitude,
           ST_X(fp.public_location::geometry) AS public_longitude,
           ${exactCols}
           fp.created_at, fp.updated_at,
           u.full_name, u.city, u.verification_status
         FROM foster_profiles fp
         JOIN users u ON u.id = fp.user_id
         WHERE fp.user_id = $1`,
        [userId]
      );
      return res.rows[0] || null;
    },

    async findAvailableProfiles({
      species,
      latitude,
      longitude,
      radiusMeters = 25000,
      availableOn,
      page = 1,
      limit = 20,
    } = {}) {
      const params = [];
      const clauses = [`fp.status = 'AVAILABLE'`, `u.account_status = 'ACTIVE'`];

      if (species && species !== 'BOTH') {
        params.push(species);
        clauses.push(`(fp.preferred_species = $${params.length} OR fp.preferred_species = 'BOTH')`);
      }

      if (availableOn) {
        params.push(availableOn);
        clauses.push(
          `fp.available_from <= $${params.length}::date AND (fp.available_until IS NULL OR fp.available_until >= $${params.length}::date)`
        );
      }

      const hasCoords =
        typeof latitude === 'number' &&
        Number.isFinite(latitude) &&
        typeof longitude === 'number' &&
        Number.isFinite(longitude);

      let distanceSelect = 'NULL::double precision AS distance_meters';
      let orderClause = 'ORDER BY fp.updated_at DESC';
      if (hasCoords) {
        params.push(longitude, latitude, radiusMeters);
        const lngIdx = params.length - 2;
        const latIdx = params.length - 1;
        const radIdx = params.length;
        clauses.push(
          `ST_DWithin(fp.public_location, ST_SetSRID(ST_MakePoint($${lngIdx}, $${latIdx}), 4326)::geography, $${radIdx})`
        );
        distanceSelect = `ROUND(ST_Distance(fp.public_location, ST_SetSRID(ST_MakePoint($${lngIdx}, $${latIdx}), 4326)::geography)::numeric, 1) AS distance_meters`;
        orderClause = 'ORDER BY distance_meters ASC, fp.updated_at DESC';
      }

      const whereSql = `WHERE ${clauses.join(' AND ')}`;
      const safeLimit = Math.min(Math.max(Number(limit), 1), 50);
      const safePage = Math.max(Number(page), 1);
      const offset = (safePage - 1) * safeLimit;

      const countRes = await db.query(
        `SELECT COUNT(*)::int AS total
         FROM foster_profiles fp
         JOIN users u ON u.id = fp.user_id
         ${whereSql}`,
        params
      );
      const total = countRes.rows[0]?.total || 0;

      const rowsRes = await db.query(
        `SELECT
           fp.id, fp.user_id, fp.preferred_species, fp.available_from, fp.available_until,
           fp.available_space, fp.capacity, fp.area_label, fp.experience, fp.additional_info, fp.status,
           ST_Y(fp.public_location::geometry) AS public_latitude,
           ST_X(fp.public_location::geometry) AS public_longitude,
           ${distanceSelect},
           fp.created_at, fp.updated_at,
           u.full_name, u.city, u.verification_status
         FROM foster_profiles fp
         JOIN users u ON u.id = fp.user_id
         ${whereSql}
         ${orderClause}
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

    async createRequest({ animalId, fosterUserId, requesterId, startDate, endDate, notes }) {
      const res = await db.query(
        `INSERT INTO foster_requests (animal_id, foster_user_id, requester_id, start_date, end_date, notes, status)
         VALUES ($1, $2, $3, $4::date, $5::date, $6, 'REQUESTED')
         RETURNING id`,
        [animalId, fosterUserId, requesterId, startDate, endDate || null, notes || null]
      );
      return this.findRequestById(res.rows[0].id);
    },

    async findRequestById(id, conn = db) {
      const res = await conn.query(
        `SELECT
           fr.id, fr.animal_id, fr.foster_user_id, fr.requester_id,
           fr.start_date, fr.end_date, fr.notes, fr.status, fr.version,
           fr.created_at, fr.updated_at,
           a.name AS animal_name, a.species AS animal_species, a.breed AS animal_breed,
           a.listing_type AS animal_listing_type, a.status AS animal_status,
           a.created_by AS animal_owner_id, a.area_label AS animal_area_label,
           fu.full_name AS foster_user_name, fu.city AS foster_user_city,
           ru.full_name AS requester_name, ru.city AS requester_city,
           ou.full_name AS owner_name
         FROM foster_requests fr
         JOIN animals a ON a.id = fr.animal_id
         JOIN users fu ON fu.id = fr.foster_user_id
         JOIN users ru ON ru.id = fr.requester_id
         JOIN users ou ON ou.id = a.created_by
         WHERE fr.id = $1`,
        [id]
      );
      return res.rows[0] || null;
    },

    async findRequestsForUser(userId, { page = 1, limit = 20 } = {}) {
      const safeLimit = Math.min(Math.max(Number(limit), 1), 50);
      const safePage = Math.max(Number(page), 1);
      const offset = (safePage - 1) * safeLimit;

      const countRes = await db.query(
        `SELECT COUNT(*)::int AS total
         FROM foster_requests fr
         JOIN animals a ON a.id = fr.animal_id
         WHERE fr.foster_user_id = $1 OR fr.requester_id = $1 OR a.created_by = $1`,
        [userId]
      );
      const total = countRes.rows[0]?.total || 0;

      const rowsRes = await db.query(
        `SELECT
           fr.id, fr.animal_id, fr.foster_user_id, fr.requester_id,
           fr.start_date, fr.end_date, fr.notes, fr.status, fr.version,
           fr.created_at, fr.updated_at,
           a.name AS animal_name, a.species AS animal_species, a.breed AS animal_breed,
           a.listing_type AS animal_listing_type, a.status AS animal_status,
           a.created_by AS animal_owner_id, a.area_label AS animal_area_label,
           fu.full_name AS foster_user_name, fu.city AS foster_user_city,
           ru.full_name AS requester_name, ru.city AS requester_city,
           ou.full_name AS owner_name
         FROM foster_requests fr
         JOIN animals a ON a.id = fr.animal_id
         JOIN users fu ON fu.id = fr.foster_user_id
         JOIN users ru ON ru.id = fr.requester_id
         JOIN users ou ON ou.id = a.created_by
         WHERE fr.foster_user_id = $1 OR fr.requester_id = $1 OR a.created_by = $1
         ORDER BY fr.updated_at DESC
         LIMIT $2 OFFSET $3`,
        [userId, safeLimit, offset]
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

    async transitionStatus({ id, animalId, fosterUserId, nextStatus, notes }) {
      return db.withTransaction(async (client) => {
        const res = await client.query(
          `UPDATE foster_requests
           SET status = $2::varchar,
               notes = COALESCE($3, notes),
               version = version + 1,
               updated_at = NOW()
           WHERE id = $1
           RETURNING id`,
          [id, nextStatus, notes || null]
        );
        if (!res.rows[0]) return null;

        if (nextStatus === 'ACTIVE') {
          await client.query(
            `UPDATE animals SET status = 'FOSTERED', updated_at = NOW()
             WHERE id = $1 AND status IN ('AVAILABLE', 'PENDING')`,
            [animalId]
          );

          await client.query(
            `UPDATE foster_profiles fp
             SET status = CASE
               WHEN (
                 SELECT COUNT(*) FROM foster_requests fr2
                 WHERE fr2.foster_user_id = $1 AND fr2.status = 'ACTIVE'
               ) >= fp.capacity THEN 'FULL'
               ELSE fp.status
             END,
                 updated_at = NOW()
             WHERE fp.user_id = $1`,
            [fosterUserId]
          );
        } else if (nextStatus === 'COMPLETED') {
          await client.query(
            `UPDATE animals SET status = 'AVAILABLE', updated_at = NOW()
             WHERE id = $1 AND status = 'FOSTERED'`,
            [animalId]
          );

          await client.query(
            `UPDATE foster_profiles fp
             SET status = CASE
               WHEN fp.status = 'FULL' AND (
                 SELECT COUNT(*) FROM foster_requests fr2
                 WHERE fr2.foster_user_id = $1 AND fr2.status = 'ACTIVE'
               ) < fp.capacity THEN 'AVAILABLE'
               ELSE fp.status
             END,
                 updated_at = NOW()
             WHERE fp.user_id = $1`,
            [fosterUserId]
          );
        }

        return this.findRequestById(id, client);
      });
    },
  };
}

export const defaultFosterRepository = createFosterRepository();
