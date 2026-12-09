import { query, withTransaction } from '../config/db.js';

export function createRescueRepository(db = { query, withTransaction }) {
  return {
    async create(data) {
      return db.withTransaction(async (client) => {
        const animalRes = await client.query(
          `INSERT INTO animals (
             name, species, breed, gender, size, color, description, health_status,
             exact_location, public_location, area_label, listing_type, status, created_by
           )
           VALUES (
             NULL, $1, 'Unknown', 'UNKNOWN', 'UNKNOWN', 'Unknown', $2, $3,
             ST_SetSRID(ST_MakePoint($4, $5), 4326)::geography,
             ST_SetSRID(ST_MakePoint($6, $7), 4326)::geography,
             $8, 'RESCUE', 'AVAILABLE', $9
           )
           RETURNING id`,
          [
            data.species,
            data.description,
            data.emergencyType,
            data.exactLongitude,
            data.exactLatitude,
            data.publicLongitude,
            data.publicLatitude,
            data.areaLabel,
            data.reporterId,
          ]
        );
        const animalId = animalRes.rows[0].id;

        const rescueRes = await client.query(
          `INSERT INTO rescue_requests (
             animal_id, reporter_id, species, animal_count, emergency_type, description,
             urgency, exact_location, public_location, area_label, status
           )
           VALUES (
             $1, $2, $3, $4, $5, $6, $7,
             ST_SetSRID(ST_MakePoint($8, $9), 4326)::geography,
             ST_SetSRID(ST_MakePoint($10, $11), 4326)::geography,
             $12, 'OPEN'
           )
           RETURNING id`,
          [
            animalId,
            data.reporterId,
            data.species,
            data.animalCount,
            data.emergencyType,
            data.description,
            data.urgency,
            data.exactLongitude,
            data.exactLatitude,
            data.publicLongitude,
            data.publicLatitude,
            data.areaLabel,
          ]
        );
        const rescueId = rescueRes.rows[0].id;

        await client.query(
          `INSERT INTO rescue_updates (rescue_request_id, actor_id, from_status, to_status, note)
           VALUES ($1, $2, NULL, 'OPEN', 'Rescue request submitted')`,
          [rescueId, data.reporterId]
        );

        return rescueId;
      });
    },

    async findRawById(id) {
      const res = await db.query(
        `SELECT id, animal_id, reporter_id, status, assigned_volunteer_id, version
         FROM rescue_requests
         WHERE id = $1`,
        [id]
      );
      return res.rows[0] || null;
    },

    async findByIdWithDetails(id, includeExact = false) {
      const exactCols = includeExact
        ? `ST_Y(rr.exact_location::geometry) AS exact_latitude, ST_X(rr.exact_location::geometry) AS exact_longitude,`
        : '';

      const res = await db.query(
        `SELECT
           rr.id, rr.animal_id, rr.reporter_id, rr.species, rr.animal_count,
           rr.emergency_type, rr.description, rr.urgency,
           ST_Y(rr.public_location::geometry) AS public_latitude,
           ST_X(rr.public_location::geometry) AS public_longitude,
           ${exactCols}
           rr.area_label, rr.status, rr.assigned_volunteer_id,
           av.full_name AS assigned_volunteer_name,
           rr.completion_notes, rr.completed_at, rr.version, rr.created_at, rr.updated_at,
           u.full_name AS reporter_name, u.verification_status AS reporter_verification_status
         FROM rescue_requests rr
         JOIN users u ON u.id = rr.reporter_id
         LEFT JOIN users av ON av.id = rr.assigned_volunteer_id
         WHERE rr.id = $1`,
        [id]
      );
      const row = res.rows[0];
      if (!row) return null;

      const [imagesRes, updatesRes] = await Promise.all([
        db.query(
          `SELECT id, image_url, is_primary, uploaded_at
           FROM animal_images
           WHERE animal_id = $1
           ORDER BY is_primary DESC, uploaded_at ASC`,
          [row.animal_id]
        ),
        db.query(
          `SELECT ru.id, ru.from_status, ru.to_status, ru.note, ru.created_at,
                  u.full_name AS actor_name
           FROM rescue_updates ru
           JOIN users u ON u.id = ru.actor_id
           WHERE ru.rescue_request_id = $1
           ORDER BY ru.created_at ASC`,
          [id]
        ),
      ]);

      return { ...row, images: imagesRes.rows, updates: updatesRes.rows };
    },

    async findMany({ status, urgency, species, reporterId, page = 1, limit = 12 } = {}) {
      const params = [];
      const clauses = [];

      if (status) {
        params.push(status);
        clauses.push(`rr.status = $${params.length}`);
      }
      if (urgency) {
        params.push(urgency);
        clauses.push(`rr.urgency = $${params.length}`);
      }
      if (species) {
        params.push(species);
        clauses.push(`rr.species = $${params.length}`);
      }
      if (reporterId) {
        params.push(reporterId);
        clauses.push(`rr.reporter_id = $${params.length}`);
      }

      const whereSql = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
      const safeLimit = Math.min(Math.max(Number(limit), 1), 50);
      const safePage = Math.max(Number(page), 1);
      const offset = (safePage - 1) * safeLimit;

      const countRes = await db.query(
        `SELECT COUNT(*)::int AS total FROM rescue_requests rr ${whereSql}`,
        params
      );
      const total = countRes.rows[0]?.total || 0;

      const rowsRes = await db.query(
        `SELECT
           rr.id, rr.animal_id, rr.reporter_id, rr.species, rr.animal_count,
           rr.emergency_type, rr.description, rr.urgency,
           ST_Y(rr.public_location::geometry) AS public_latitude,
           ST_X(rr.public_location::geometry) AS public_longitude,
           rr.area_label, rr.status, rr.assigned_volunteer_id,
           av.full_name AS assigned_volunteer_name,
           rr.completion_notes, rr.completed_at, rr.created_at, rr.updated_at,
           u.full_name AS reporter_name,
           img.image_url AS primary_image_url
         FROM rescue_requests rr
         JOIN users u ON u.id = rr.reporter_id
         LEFT JOIN users av ON av.id = rr.assigned_volunteer_id
         LEFT JOIN LATERAL (
           SELECT image_url FROM animal_images ai
           WHERE ai.animal_id = rr.animal_id
           ORDER BY ai.is_primary DESC, ai.uploaded_at ASC
           LIMIT 1
         ) img ON TRUE
         ${whereSql}
         ORDER BY
           CASE rr.urgency
             WHEN 'CRITICAL' THEN 1
             WHEN 'HIGH' THEN 2
             WHEN 'MEDIUM' THEN 3
             ELSE 4
           END ASC,
           rr.created_at DESC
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

    async findNearby({ latitude, longitude, radiusMeters = 10000 } = {}) {
      const res = await db.query(
        `SELECT
           rr.id, rr.animal_id, rr.reporter_id, rr.species, rr.animal_count,
           rr.emergency_type, rr.description, rr.urgency,
           ST_Y(rr.public_location::geometry) AS public_latitude,
           ST_X(rr.public_location::geometry) AS public_longitude,
           ROUND(ST_Distance(
             rr.public_location,
             ST_SetSRID(ST_MakePoint($2, $1), 4326)::geography
           )::numeric, 1) AS distance_meters,
           rr.area_label, rr.status, rr.assigned_volunteer_id,
           av.full_name AS assigned_volunteer_name,
           rr.completion_notes, rr.completed_at, rr.created_at, rr.updated_at,
           u.full_name AS reporter_name,
           img.image_url AS primary_image_url
         FROM rescue_requests rr
         JOIN users u ON u.id = rr.reporter_id
         LEFT JOIN users av ON av.id = rr.assigned_volunteer_id
         LEFT JOIN LATERAL (
           SELECT image_url FROM animal_images ai
           WHERE ai.animal_id = rr.animal_id
           ORDER BY ai.is_primary DESC, ai.uploaded_at ASC
           LIMIT 1
         ) img ON TRUE
         WHERE rr.status IN ('OPEN', 'ASSIGNED')
           AND ST_DWithin(
             rr.public_location,
             ST_SetSRID(ST_MakePoint($2, $1), 4326)::geography,
             $3
           )
         ORDER BY distance_meters ASC, rr.created_at DESC
         LIMIT 50`,
        [latitude, longitude, radiusMeters]
      );
      return res.rows;
    },

    async assignVolunteer({ id, volunteerId, actorId, note }) {
      return db.withTransaction(async (client) => {
        const lockRes = await client.query(
          `SELECT id, status, assigned_volunteer_id FROM rescue_requests WHERE id = $1 FOR UPDATE`,
          [id]
        );
        const current = lockRes.rows[0];
        if (!current) return { outcome: 'NOT_FOUND' };
        if (current.status !== 'OPEN') {
          return { outcome: 'CONFLICT', currentStatus: current.status };
        }

        await client.query(
          `UPDATE rescue_requests
           SET status = 'ASSIGNED',
               assigned_volunteer_id = $2,
               version = version + 1,
               updated_at = NOW()
           WHERE id = $1`,
          [id, volunteerId]
        );

        await client.query(
          `INSERT INTO rescue_updates (rescue_request_id, actor_id, from_status, to_status, note)
           VALUES ($1, $2, 'OPEN', 'ASSIGNED', $3)`,
          [id, actorId, note || 'Dispatched to verified volunteer']
        );

        return { outcome: 'ASSIGNED' };
      });
    },

    async acceptExclusive({ id, volunteerId, note }) {
      return db.withTransaction(async (client) => {
        const lockRes = await client.query(
          `SELECT id, reporter_id, status, assigned_volunteer_id
           FROM rescue_requests
           WHERE id = $1
           FOR UPDATE`,
          [id]
        );
        const current = lockRes.rows[0];
        if (!current) return { outcome: 'NOT_FOUND' };

        const canClaim =
          current.status === 'OPEN' ||
          (current.status === 'ASSIGNED' && current.assigned_volunteer_id === volunteerId);

        if (!canClaim) {
          return { outcome: 'CONFLICT', currentStatus: current.status };
        }

        await client.query(
          `UPDATE rescue_requests
           SET status = 'ACCEPTED',
               assigned_volunteer_id = $2,
               version = version + 1,
               updated_at = NOW()
           WHERE id = $1`,
          [id, volunteerId]
        );

        await client.query(
          `INSERT INTO rescue_updates (rescue_request_id, actor_id, from_status, to_status, note)
           VALUES ($1, $2, $3, 'ACCEPTED', $4)`,
          [id, volunteerId, current.status, note || 'Accepted by verified volunteer']
        );

        return { outcome: 'ACCEPTED', reporterId: current.reporter_id };
      });
    },

    async declineDispatch({ id, volunteerId, note }) {
      return db.withTransaction(async (client) => {
        const lockRes = await client.query(
          `SELECT id, status, assigned_volunteer_id FROM rescue_requests WHERE id = $1 FOR UPDATE`,
          [id]
        );
        const current = lockRes.rows[0];
        if (!current) return { outcome: 'NOT_FOUND' };
        if (current.status !== 'ASSIGNED') {
          return { outcome: 'CONFLICT', currentStatus: current.status };
        }
        if (current.assigned_volunteer_id !== volunteerId) {
          return { outcome: 'FORBIDDEN' };
        }

        await client.query(
          `UPDATE rescue_requests
           SET status = 'OPEN',
               assigned_volunteer_id = NULL,
               version = version + 1,
               updated_at = NOW()
           WHERE id = $1`,
          [id]
        );

        await client.query(
          `INSERT INTO rescue_updates (rescue_request_id, actor_id, from_status, to_status, note)
           VALUES ($1, $2, 'ASSIGNED', 'OPEN', $3)`,
          [id, volunteerId, note || 'Assignment declined; returned to open queue']
        );

        return { outcome: 'DECLINED' };
      });
    },

    async updateStatusWithLog({ id, animalId, fromStatus, toStatus, note, completionNotes, actorId }) {
      const completedAt =
        toStatus === 'RESCUED' || toStatus === 'CLOSED' ? new Date().toISOString() : null;
      return db.withTransaction(async (client) => {
        await client.query(
          `UPDATE rescue_requests
           SET status = $2,
               completion_notes = COALESCE($3, completion_notes),
               completed_at = COALESCE(completed_at, $4::timestamptz),
               version = version + 1,
               updated_at = NOW()
           WHERE id = $1`,
          [id, toStatus, completionNotes || null, completedAt]
        );

        await client.query(
          `INSERT INTO rescue_updates (rescue_request_id, actor_id, from_status, to_status, note)
           VALUES ($1, $2, $3, $4, $5)`,
          [id, actorId, fromStatus, toStatus, note || null]
        );

        if (toStatus === 'RESCUED') {
          await client.query(`UPDATE animals SET status = 'RESCUED', updated_at = NOW() WHERE id = $1`, [animalId]);
        } else if (toStatus === 'CLOSED' || toStatus === 'CANCELLED') {
          await client.query(`UPDATE animals SET status = 'CLOSED', updated_at = NOW() WHERE id = $1`, [animalId]);
        }
      });
    },
  };
}

export const defaultRescueRepository = createRescueRepository();
