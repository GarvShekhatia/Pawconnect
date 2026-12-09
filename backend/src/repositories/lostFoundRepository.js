import { query, withTransaction } from '../config/db.js';

export function createLostFoundRepository(db = { query, withTransaction }) {
  return {
    async create({
      reportType,
      name,
      species,
      breed,
      color,
      gender,
      ageMonths,
      distinguishingFeatures,
      additionalObservations,
      eventTimestamp,
      exactLatitude,
      exactLongitude,
      publicLatitude,
      publicLongitude,
      areaLabel,
      reporterId,
    }) {
      return db.withTransaction(async (client) => {
        const animalRes = await client.query(
          `INSERT INTO animals (
             name, species, breed, age_months, gender, size, color, description,
             exact_location, public_location, area_label, listing_type, status, created_by
           )
           VALUES (
             $1, $2, $3, $4, $5, 'UNKNOWN', $6, $7,
             ST_SetSRID(ST_MakePoint($9, $8), 4326)::geography,
             ST_SetSRID(ST_MakePoint($11, $10), 4326)::geography,
             $12, $13, 'AVAILABLE', $14
           )
           RETURNING id`,
          [
            name || null,
            species,
            breed || 'Unknown',
            ageMonths ?? null,
            gender || 'UNKNOWN',
            color || 'Unknown',
            distinguishingFeatures,
            exactLatitude,
            exactLongitude,
            publicLatitude,
            publicLongitude,
            areaLabel,
            reportType,
            reporterId,
          ]
        );
        const animalId = animalRes.rows[0].id;

        const lfRes = await client.query(
          `INSERT INTO lost_found_reports (
             animal_id, reporter_id, report_type, event_timestamp,
             exact_location, public_location, area_label,
             distinguishing_features, additional_observations, status
           )
           VALUES (
             $1, $2, $3, $4::timestamptz,
             ST_SetSRID(ST_MakePoint($6, $5), 4326)::geography,
             ST_SetSRID(ST_MakePoint($8, $7), 4326)::geography,
             $9, $10, $11, 'ACTIVE'
           )
           RETURNING id`,
          [
            animalId,
            reporterId,
            reportType,
            eventTimestamp,
            exactLatitude,
            exactLongitude,
            publicLatitude,
            publicLongitude,
            areaLabel,
            distinguishingFeatures,
            additionalObservations || null,
          ]
        );

        return lfRes.rows[0].id;
      });
    },

    async findRawById(id) {
      const res = await db.query(
        `SELECT lfr.id, lfr.animal_id, lfr.reporter_id, lfr.report_type, a.species, lfr.status,
                lfr.reunited_with_report_id, a.status AS animal_status,
                ST_Y(lfr.public_location::geometry) AS public_latitude,
                ST_X(lfr.public_location::geometry) AS public_longitude,
                lfr.area_label
         FROM lost_found_reports lfr
         JOIN animals a ON a.id = lfr.animal_id
         WHERE lfr.id = $1`,
        [id]
      );
      return res.rows[0] || null;
    },

    async findByIdWithDetails(id, includeExact = false) {
      const exactCols = includeExact
        ? `ST_Y(lfr.exact_location::geometry) AS exact_latitude, ST_X(lfr.exact_location::geometry) AS exact_longitude,`
        : '';

      const res = await db.query(
        `SELECT
           lfr.id, lfr.animal_id, lfr.reporter_id, lfr.report_type, lfr.event_timestamp,
           ST_Y(lfr.public_location::geometry) AS public_latitude,
           ST_X(lfr.public_location::geometry) AS public_longitude,
           ${exactCols}
           lfr.area_label, lfr.distinguishing_features, lfr.additional_observations,
           lfr.status, lfr.reunited_with_report_id, lfr.reunited_at,
           lfr.created_at, lfr.updated_at,
           a.name AS animal_name, a.species, a.breed, a.color, a.gender, a.age_months,
           u.full_name AS reporter_name, u.verification_status AS reporter_verification_status
         FROM lost_found_reports lfr
         JOIN animals a ON a.id = lfr.animal_id
         JOIN users u ON u.id = lfr.reporter_id
         WHERE lfr.id = $1`,
        [id]
      );
      const row = res.rows[0];
      if (!row) return null;

      const imagesRes = await db.query(
        `SELECT id, image_url, is_primary, uploaded_at
         FROM animal_images
         WHERE animal_id = $1
         ORDER BY is_primary DESC, uploaded_at ASC`,
        [row.animal_id]
      );

      return { ...row, images: imagesRes.rows };
    },

    async findMany({
      reportType,
      species,
      status,
      city,
      q,
      reporterId,
      latitude,
      longitude,
      radiusMeters = 25000,
      fromDate,
      toDate,
      page = 1,
      limit = 12,
    } = {}) {
      const params = [];
      const clauses = [];

      if (reportType) {
        params.push(reportType);
        clauses.push(`lfr.report_type = $${params.length}`);
      }
      if (species) {
        params.push(species);
        clauses.push(`a.species = $${params.length}`);
      }
      if (status) {
        params.push(status);
        clauses.push(`lfr.status = $${params.length}`);
      }
      if (city) {
        params.push(`%${city}%`);
        clauses.push(`lfr.area_label ILIKE $${params.length}`);
      }
      if (reporterId) {
        params.push(reporterId);
        clauses.push(`lfr.reporter_id = $${params.length}`);
      }
      if (q) {
        params.push(`%${q}%`);
        clauses.push(
          `(COALESCE(a.name, '') ILIKE $${params.length} OR a.breed ILIKE $${params.length} OR a.color ILIKE $${params.length} OR lfr.distinguishing_features ILIKE $${params.length})`
        );
      }
      if (fromDate) {
        params.push(fromDate);
        clauses.push(`lfr.event_timestamp >= $${params.length}::timestamptz`);
      }
      if (toDate) {
        params.push(toDate);
        clauses.push(`lfr.event_timestamp <= $${params.length}::timestamptz`);
      }

      const hasCoords =
        typeof latitude === 'number' &&
        Number.isFinite(latitude) &&
        typeof longitude === 'number' &&
        Number.isFinite(longitude);

      let distanceSelect = 'NULL::double precision AS distance_meters';
      let orderClause = 'ORDER BY lfr.event_timestamp DESC';

      if (hasCoords) {
        params.push(longitude, latitude, radiusMeters);
        const lngIdx = params.length - 2;
        const latIdx = params.length - 1;
        const radIdx = params.length;
        clauses.push(
          `ST_DWithin(lfr.public_location, ST_SetSRID(ST_MakePoint($${lngIdx}, $${latIdx}), 4326)::geography, $${radIdx})`
        );
        distanceSelect = `ROUND(ST_Distance(lfr.public_location, ST_SetSRID(ST_MakePoint($${lngIdx}, $${latIdx}), 4326)::geography)::numeric, 1) AS distance_meters`;
        orderClause = 'ORDER BY distance_meters ASC, lfr.event_timestamp DESC';
      }

      const whereSql = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
      const safeLimit = Math.min(Math.max(Number(limit), 1), 50);
      const safePage = Math.max(Number(page), 1);
      const offset = (safePage - 1) * safeLimit;

      const countRes = await db.query(
        `SELECT COUNT(*)::int AS total
         FROM lost_found_reports lfr
         JOIN animals a ON a.id = lfr.animal_id
         ${whereSql}`,
        params
      );
      const total = countRes.rows[0]?.total || 0;

      const rowsRes = await db.query(
        `SELECT
           lfr.id, lfr.animal_id, lfr.reporter_id, lfr.report_type, lfr.event_timestamp,
           ST_Y(lfr.public_location::geometry) AS public_latitude,
           ST_X(lfr.public_location::geometry) AS public_longitude,
           ${distanceSelect},
           lfr.area_label, lfr.distinguishing_features, lfr.status, lfr.reunited_with_report_id,
           lfr.created_at, lfr.updated_at,
           a.name AS animal_name, a.species, a.breed, a.color, a.gender, a.age_months,
           u.full_name AS reporter_name,
           img.image_url AS primary_image_url
         FROM lost_found_reports lfr
         JOIN animals a ON a.id = lfr.animal_id
         JOIN users u ON u.id = lfr.reporter_id
         LEFT JOIN LATERAL (
           SELECT image_url FROM animal_images ai
           WHERE ai.animal_id = lfr.animal_id
           ORDER BY ai.is_primary DESC, ai.uploaded_at ASC
           LIMIT 1
         ) img ON TRUE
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

    async findCandidateMatches({ id, oppositeType, species, publicLatitude, publicLongitude }) {
      const res = await db.query(
        `SELECT
           lfr.id, lfr.animal_id, lfr.reporter_id, lfr.report_type, lfr.event_timestamp,
           ST_Y(lfr.public_location::geometry) AS public_latitude,
           ST_X(lfr.public_location::geometry) AS public_longitude,
           ROUND(ST_Distance(
             lfr.public_location,
             ST_SetSRID(ST_MakePoint($4, $3), 4326)::geography
           )::numeric, 1) AS distance_meters,
           lfr.area_label, lfr.distinguishing_features, lfr.status,
           a.name AS animal_name, a.species, a.breed, a.color, a.gender,
           u.full_name AS reporter_name,
           img.image_url AS primary_image_url
         FROM lost_found_reports lfr
         JOIN animals a ON a.id = lfr.animal_id
         JOIN users u ON u.id = lfr.reporter_id
         LEFT JOIN LATERAL (
           SELECT image_url FROM animal_images ai
           WHERE ai.animal_id = lfr.animal_id
           ORDER BY ai.is_primary DESC, ai.uploaded_at ASC
           LIMIT 1
         ) img ON TRUE
         WHERE lfr.id <> $1
           AND lfr.report_type = $2
           AND lfr.status IN ('ACTIVE', 'POSSIBLE_MATCH')
           AND (a.species = $5 OR a.species = 'UNKNOWN' OR $5 = 'UNKNOWN')
           AND ST_DWithin(
             lfr.public_location,
             ST_SetSRID(ST_MakePoint($4, $3), 4326)::geography,
             25000
           )
         ORDER BY distance_meters ASC, lfr.event_timestamp DESC
         LIMIT 10`,
        [id, oppositeType, publicLatitude, publicLongitude, species]
      );
      return res.rows;
    },

    async updateStatus({ id, animalId, status, reunitedWithReportId }) {
      const reunitedAt = status === 'REUNITED' ? new Date().toISOString() : null;
      return db.withTransaction(async (client) => {
        await client.query(
          `UPDATE lost_found_reports
           SET status = $2::varchar,
               reunited_with_report_id = COALESCE($3::uuid, reunited_with_report_id),
               reunited_at = CASE
                 WHEN $2::varchar = 'REUNITED' THEN COALESCE(reunited_at, $4::timestamptz)
                 ELSE reunited_at
               END,
               updated_at = NOW()
           WHERE id = $1`,
          [id, status, reunitedWithReportId || null, reunitedAt]
        );

        if (status === 'REUNITED' || status === 'CLOSED') {
          await client.query(
            `UPDATE animals
             SET status = $2::varchar,
                 version = version + 1,
                 updated_at = NOW()
             WHERE id = $1 AND status NOT IN ('ARCHIVED', 'REMOVED')`,
            [animalId, status]
          );
        }

        if (status === 'REUNITED' && reunitedWithReportId) {
          const counterpartRes = await client.query(
            `SELECT id, animal_id, status
             FROM lost_found_reports
             WHERE id = $1
             FOR UPDATE`,
            [reunitedWithReportId]
          );
          const counterpart = counterpartRes.rows[0];
          if (counterpart && counterpart.status !== 'CLOSED') {
            await client.query(
              `UPDATE lost_found_reports
               SET status = 'REUNITED',
                   reunited_with_report_id = COALESCE(reunited_with_report_id, $2::uuid),
                   reunited_at = COALESCE(reunited_at, $3::timestamptz),
                   updated_at = NOW()
               WHERE id = $1`,
              [counterpart.id, id, reunitedAt]
            );
            await client.query(
              `UPDATE animals
               SET status = 'REUNITED',
                   version = version + 1,
                   updated_at = NOW()
               WHERE id = $1 AND status NOT IN ('ARCHIVED', 'REMOVED')`,
              [counterpart.animal_id]
            );
          }
        }
      });
    },
  };
}

export const defaultLostFoundRepository = createLostFoundRepository();
