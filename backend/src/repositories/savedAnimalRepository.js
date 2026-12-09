import { query } from '../config/db.js';

export function createSavedAnimalRepository(db = { query }) {
  return {
    async save(userId, animalId) {
      await db.query(
        `INSERT INTO saved_animals (user_id, animal_id)
         VALUES ($1, $2)
         ON CONFLICT (user_id, animal_id) DO NOTHING`,
        [userId, animalId]
      );
    },

    async unsave(userId, animalId) {
      await db.query(
        `DELETE FROM saved_animals WHERE user_id = $1 AND animal_id = $2`,
        [userId, animalId]
      );
    },

    async findByUser(userId, { page = 1, limit = 12 } = {}) {
      const safeLimit = Math.min(Math.max(Number(limit), 1), 50);
      const safePage = Math.max(Number(page), 1);
      const offset = (safePage - 1) * safeLimit;

      const countRes = await db.query(
        `SELECT COUNT(*)::int AS total
         FROM saved_animals sa
         JOIN animals a ON a.id = sa.animal_id
         WHERE sa.user_id = $1 AND a.status NOT IN ('ARCHIVED', 'REMOVED')`,
        [userId]
      );
      const total = countRes.rows[0]?.total || 0;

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
          TRUE AS is_saved,
          sa.created_at AS saved_at
        FROM saved_animals sa
        JOIN animals a ON a.id = sa.animal_id
        JOIN users u ON u.id = a.created_by
        LEFT JOIN LATERAL (
          SELECT image_url
          FROM animal_images ai
          WHERE ai.animal_id = a.id
          ORDER BY ai.is_primary DESC, ai.uploaded_at ASC
          LIMIT 1
        ) img ON TRUE
        WHERE sa.user_id = $1 AND a.status NOT IN ('ARCHIVED', 'REMOVED')
        ORDER BY sa.created_at DESC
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
  };
}

export const defaultSavedAnimalRepository = createSavedAnimalRepository();
