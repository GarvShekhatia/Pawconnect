import { query, withTransaction } from '../config/db.js';

function buildFilterClauses(filters, params) {
  const clauses = [];

  if (filters.status) {
    if (
      filters.publicDiscovery &&
      ['REUNITED', 'CLOSED', 'ARCHIVED', 'REMOVED'].includes(filters.status)
    ) {
      clauses.push('1 = 0');
    } else {
      params.push(filters.status);
      clauses.push(`a.status = $${params.length}`);
    }
  } else if (filters.includeOwnerInactive) {
    clauses.push(`a.status NOT IN ('ARCHIVED', 'REMOVED')`);
  } else {
    clauses.push(`a.status NOT IN ('ARCHIVED', 'REMOVED', 'REUNITED', 'CLOSED')`);
  }

  if (filters.listingType) {
    params.push(filters.listingType);
    clauses.push(`a.listing_type = $${params.length}`);
  }

  if (filters.species) {
    params.push(filters.species);
    clauses.push(`a.species = $${params.length}`);
  }

  if (filters.gender) {
    params.push(filters.gender);
    clauses.push(`a.gender = $${params.length}`);
  }

  if (filters.size) {
    params.push(filters.size);
    clauses.push(`a.size = $${params.length}`);
  }

  if (filters.vaccinated) {
    params.push(filters.vaccinated);
    clauses.push(`a.vaccinated = $${params.length}`);
  }

  if (filters.sterilized) {
    params.push(filters.sterilized);
    clauses.push(`a.sterilized = $${params.length}`);
  }

  if (filters.ageMinMonths !== undefined && filters.ageMinMonths !== null) {
    params.push(filters.ageMinMonths);
    clauses.push(`a.age_months IS NOT NULL AND a.age_months >= $${params.length}`);
  }

  if (filters.ageMaxMonths !== undefined && filters.ageMaxMonths !== null) {
    params.push(filters.ageMaxMonths);
    clauses.push(`a.age_months IS NOT NULL AND a.age_months <= $${params.length}`);
  }

  if (filters.city) {
    params.push(`%${filters.city}%`);
    clauses.push(`a.area_label ILIKE $${params.length}`);
  }

  if (filters.createdBy) {
    params.push(filters.createdBy);
    clauses.push(`a.created_by = $${params.length}`);
  }

  if (filters.q) {
    params.push(`%${filters.q}%`);
    clauses.push(
      `(COALESCE(a.name, '') ILIKE $${params.length} OR a.breed ILIKE $${params.length} OR a.color ILIKE $${params.length} OR a.description ILIKE $${params.length} OR a.area_label ILIKE $${params.length})`
    );
  }

  return clauses;
}

export function createAnimalRepository(db = { query, withTransaction }) {
  return {
    async create(data) {
      const sql = `
        INSERT INTO animals (
          name, species, breed, age_months, gender, size, color, description,
          health_status, vaccinated, dewormed, sterilized, temperament,
          activity_level, good_with_dogs, good_with_cats, good_with_kids,
          exact_location, public_location, area_label, listing_type, status, created_by
        )
        VALUES (
          $1, $2, $3, $4, $5, $6, $7, $8,
          $9, $10, $11, $12, $13::jsonb,
          $14, $15, $16, $17,
          ST_SetSRID(ST_MakePoint($18, $19), 4326)::geography,
          ST_SetSRID(ST_MakePoint($20, $21), 4326)::geography,
          $22, $23, $24, $25
        )
        RETURNING id
      `;
      const params = [
        data.name || null,
        data.species,
        data.breed || 'Unknown',
        data.ageMonths ?? null,
        data.gender || 'UNKNOWN',
        data.size || 'UNKNOWN',
        data.color || 'Unknown',
        data.description,
        data.healthStatus || 'Unknown',
        data.vaccinated || 'UNKNOWN',
        data.dewormed || 'UNKNOWN',
        data.sterilized || 'UNKNOWN',
        JSON.stringify(data.temperament || []),
        data.activityLevel || 'UNKNOWN',
        data.goodWithDogs || 'UNKNOWN',
        data.goodWithCats || 'UNKNOWN',
        data.goodWithKids || 'UNKNOWN',
        data.exactLongitude,
        data.exactLatitude,
        data.publicLongitude,
        data.publicLatitude,
        data.areaLabel,
        data.listingType,
        data.status || 'AVAILABLE',
        data.createdBy,
      ];
      const res = await db.query(sql, params);
      return this.findByIdWithDetails(res.rows[0].id, data.createdBy);
    },

    async findRawById(id) {
      const res = await db.query(
        `SELECT id, created_by, status, listing_type, version FROM animals WHERE id = $1`,
        [id]
      );
      return res.rows[0] || null;
    },

    async findByIdWithDetails(id, viewerId = null) {
      const params = [id];
      let savedSelect = 'FALSE AS is_saved';
      if (viewerId) {
        params.push(viewerId);
        savedSelect = `EXISTS (
          SELECT 1 FROM saved_animals sa WHERE sa.animal_id = a.id AND sa.user_id = $2
        ) AS is_saved`;
      }

      const animalRes = await db.query(
        `SELECT
          a.id, a.name, a.species, a.breed, a.age_months, a.gender, a.size, a.color,
          a.description, a.health_status, a.vaccinated, a.dewormed, a.sterilized,
          a.temperament, a.activity_level, a.good_with_dogs, a.good_with_cats, a.good_with_kids,
          ST_Y(a.public_location::geometry) AS public_latitude,
          ST_X(a.public_location::geometry) AS public_longitude,
          a.area_label, a.listing_type, a.status, a.created_by, a.version,
          a.archived_at, a.created_at, a.updated_at,
          u.full_name AS poster_full_name,
          u.profile_image_url AS poster_profile_image_url,
          u.city AS poster_city,
          u.role AS poster_role,
          u.verification_status AS poster_verification_status,
          ${savedSelect}
        FROM animals a
        JOIN users u ON u.id = a.created_by
        WHERE a.id = $1`,
        params
      );

      const row = animalRes.rows[0];
      if (!row) return null;

      const imgRes = await db.query(
        `SELECT id, animal_id, object_key, image_url, is_primary,
                ai_species_suggestion, ai_confidence, quality_acceptable, quality_message,
                uploaded_at
         FROM animal_images
         WHERE animal_id = $1
         ORDER BY is_primary DESC, uploaded_at ASC`,
        [id]
      );

      return { ...row, images: imgRes.rows };
    },

    async findMany(filters = {}, viewerId = null) {
      const params = [];
      const clauses = buildFilterClauses(filters, params);

      const hasNearby =
        filters.latitude !== undefined &&
        filters.longitude !== undefined &&
        filters.radius !== undefined;

      let distanceSelect = 'NULL::double precision AS distance_meters';
      let orderClause = 'ORDER BY a.created_at DESC';

      if (hasNearby) {
        params.push(filters.longitude, filters.latitude, filters.radius);
        const lngIdx = params.length - 2;
        const latIdx = params.length - 1;
        const radIdx = params.length;

        clauses.push(
          `ST_DWithin(a.exact_location, ST_SetSRID(ST_MakePoint($${lngIdx}, $${latIdx}), 4326)::geography, $${radIdx})`
        );
        distanceSelect = `
          (ROUND(ST_Distance(a.public_location, ST_SetSRID(ST_MakePoint($${lngIdx}, $${latIdx}), 4326)::geography)::numeric / 50.0) * 50)::double precision AS distance_meters
        `;
        orderClause = 'ORDER BY distance_meters ASC, a.created_at DESC';
      }

      let savedSelect = 'FALSE AS is_saved';
      if (viewerId) {
        params.push(viewerId);
        savedSelect = `EXISTS (
          SELECT 1 FROM saved_animals sa WHERE sa.animal_id = a.id AND sa.user_id = $${params.length}
        ) AS is_saved`;
      }

      const whereSql = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
      const limit = Math.min(Math.max(Number(filters.limit || 12), 1), 50);
      const page = Math.max(Number(filters.page || 1), 1);
      const offset = (page - 1) * limit;

      // Count query uses only filter clauses (excluding trailing viewerId if added)
      const countParams = viewerId ? params.slice(0, params.length - 1) : params;
      const countRes = await db.query(
        `SELECT COUNT(*)::int AS total FROM animals a ${whereSql}`,
        countParams
      );
      const total = countRes.rows[0]?.total || 0;

      const listParams = [...params, limit, offset];
      const limitIdx = listParams.length - 1;
      const offsetIdx = listParams.length;

      const rowsRes = await db.query(
        `SELECT
          a.id, a.name, a.species, a.breed, a.age_months, a.gender, a.size, a.color,
          a.description, a.health_status, a.vaccinated, a.dewormed, a.sterilized,
          a.temperament, a.activity_level, a.good_with_dogs, a.good_with_cats, a.good_with_kids,
          ST_Y(a.public_location::geometry) AS public_latitude,
          ST_X(a.public_location::geometry) AS public_longitude,
          a.area_label, a.listing_type, a.status, a.created_by, a.created_at, a.updated_at,
          u.full_name AS poster_full_name,
          u.verification_status AS poster_verification_status,
          u.role AS poster_role,
          img.image_url AS primary_image_url,
          ${distanceSelect},
          ${savedSelect}
        FROM animals a
        JOIN users u ON u.id = a.created_by
        LEFT JOIN LATERAL (
          SELECT image_url
          FROM animal_images ai
          WHERE ai.animal_id = a.id
          ORDER BY ai.is_primary DESC, ai.uploaded_at ASC
          LIMIT 1
        ) img ON TRUE
        ${whereSql}
        ${orderClause}
        LIMIT $${limitIdx} OFFSET $${offsetIdx}`,
        listParams
      );

      return {
        items: rowsRes.rows,
        pagination: {
          page,
          limit,
          total,
          totalPages: Math.max(1, Math.ceil(total / limit)),
        },
      };
    },

    async update(id, data, viewerId) {
      const sets = [];
      const params = [id];

      const addSet = (col, val, cast = '') => {
        if (val !== undefined) {
          params.push(val);
          sets.push(`${col} = $${params.length}${cast}`);
        }
      };

      addSet('name', data.name);
      addSet('species', data.species);
      addSet('breed', data.breed);
      if (data.ageMonths !== undefined) addSet('age_months', data.ageMonths);
      addSet('gender', data.gender);
      addSet('size', data.size);
      addSet('color', data.color);
      addSet('description', data.description);
      addSet('health_status', data.healthStatus);
      addSet('vaccinated', data.vaccinated);
      addSet('dewormed', data.dewormed);
      addSet('sterilized', data.sterilized);
      if (data.temperament !== undefined) {
        addSet('temperament', JSON.stringify(data.temperament), '::jsonb');
      }
      addSet('activity_level', data.activityLevel);
      addSet('good_with_dogs', data.goodWithDogs);
      addSet('good_with_cats', data.goodWithCats);
      addSet('good_with_kids', data.goodWithKids);
      addSet('area_label', data.areaLabel);
      addSet('listing_type', data.listingType);

      if (data.exactLongitude !== undefined && data.exactLatitude !== undefined) {
        params.push(data.exactLongitude, data.exactLatitude);
        sets.push(
          `exact_location = ST_SetSRID(ST_MakePoint($${params.length - 1}, $${params.length}), 4326)::geography`
        );
        params.push(data.publicLongitude, data.publicLatitude);
        sets.push(
          `public_location = ST_SetSRID(ST_MakePoint($${params.length - 1}, $${params.length}), 4326)::geography`
        );
      }

      sets.push('version = version + 1', 'updated_at = NOW()');

      await db.query(
        `UPDATE animals SET ${sets.join(', ')} WHERE id = $1`,
        params
      );
      return this.findByIdWithDetails(id, viewerId);
    },

    async updateStatus(id, status, viewerId) {
      const archivedExpr = status === 'ARCHIVED' ? 'NOW()' : 'NULL';
      await db.withTransaction(async (client) => {
        await client.query(
          `UPDATE animals
           SET status = $2,
               archived_at = ${archivedExpr},
               version = version + 1,
               updated_at = NOW()
           WHERE id = $1`,
          [id, status]
        );

        if (status === 'REUNITED') {
          await client.query(
            `UPDATE lost_found_reports
             SET status = 'REUNITED',
                 reunited_at = COALESCE(reunited_at, NOW()),
                 updated_at = NOW()
             WHERE animal_id = $1 AND status IN ('ACTIVE', 'POSSIBLE_MATCH')`,
            [id]
          );
        } else if (status === 'CLOSED' || status === 'ARCHIVED' || status === 'REMOVED') {
          await client.query(
            `UPDATE lost_found_reports
             SET status = 'CLOSED',
                 updated_at = NOW()
             WHERE animal_id = $1 AND status IN ('ACTIVE', 'POSSIBLE_MATCH')`,
            [id]
          );
        }
      });
      return this.findByIdWithDetails(id, viewerId);
    },

    async countImages(animalId) {
      const res = await db.query(
        `SELECT COUNT(*)::int AS count FROM animal_images WHERE animal_id = $1`,
        [animalId]
      );
      return res.rows[0]?.count || 0;
    },

    async addImages(animalId, items) {
      return db.withTransaction(async (client) => {
        const countRes = await client.query(
          `SELECT COUNT(*)::int AS count FROM animal_images WHERE animal_id = $1`,
          [animalId]
        );
        let hasPrimary = (countRes.rows[0]?.count || 0) > 0;
        const inserted = [];

        for (const item of items) {
          const isPrimary = !hasPrimary;
          hasPrimary = true;
          const res = await client.query(
            `INSERT INTO animal_images (
               animal_id, object_key, image_url, image_sha256, is_primary,
               ai_species_suggestion, ai_confidence, quality_acceptable, quality_message
             )
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
             RETURNING id, animal_id, object_key, image_url, image_sha256, is_primary,
                       ai_species_suggestion, ai_confidence, quality_acceptable, quality_message,
                       uploaded_at`,
            [
              animalId,
              item.objectKey,
              item.url,
              item.imageSha256 ?? null,
              isPrimary,
              item.aiSpeciesSuggestion ?? null,
              item.aiConfidence ?? null,
              item.qualityAcceptable ?? null,
              item.qualityMessage ?? null,
            ]
          );
          inserted.push(res.rows[0]);
        }
        return inserted;
      });
    },

    async findImageById(animalId, imageId) {
      const res = await db.query(
        `SELECT id, animal_id, object_key, image_url, is_primary
         FROM animal_images
         WHERE id = $1 AND animal_id = $2`,
        [imageId, animalId]
      );
      return res.rows[0] || null;
    },

    async deleteImage(animalId, imageId) {
      return db.withTransaction(async (client) => {
        const deletedRes = await client.query(
          `DELETE FROM animal_images WHERE id = $1 AND animal_id = $2 RETURNING object_key, is_primary`,
          [imageId, animalId]
        );
        const deleted = deletedRes.rows[0];
        if (!deleted) return null;

        if (deleted.is_primary) {
          await client.query(
            `UPDATE animal_images
             SET is_primary = TRUE
             WHERE id = (
               SELECT id FROM animal_images
               WHERE animal_id = $1
               ORDER BY uploaded_at ASC
               LIMIT 1
             )`,
            [animalId]
          );
        }
        return deleted;
      });
    },

    async setPrimaryImage(animalId, imageId) {
      return db.withTransaction(async (client) => {
        const target = await client.query(
          `SELECT id FROM animal_images WHERE id = $1 AND animal_id = $2`,
          [imageId, animalId]
        );
        if (target.rowCount === 0) return false;

        await client.query(
          `UPDATE animal_images SET is_primary = FALSE WHERE animal_id = $1 AND is_primary = TRUE`,
          [animalId]
        );
        await client.query(
          `UPDATE animal_images SET is_primary = TRUE WHERE id = $1`,
          [imageId]
        );
        return true;
      });
    },
  };
}

export const defaultAnimalRepository = createAnimalRepository();
