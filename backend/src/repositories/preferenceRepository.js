import { query } from '../config/db.js';

function mapPreferenceRow(row) {
  if (!row) return null;
  return {
    userId: row.user_id,
    preferredSpecies: row.preferred_species,
    preferredSize: row.preferred_size,
    minAgeMonths: row.min_age_months,
    maxAgeMonths: row.max_age_months,
    livingEnvironment: row.living_environment,
    activityLevel: row.activity_level,
    hasOtherPets: row.has_other_pets,
    hasDogs: row.has_dogs,
    hasCats: row.has_cats,
    hasChildren: row.has_children,
    petExperience: row.pet_experience,
    preferredDistanceKm: row.preferred_distance_km,
    areaLabel: row.area_label || '',
    latitude: row.latitude != null ? Number(row.latitude) : null,
    longitude: row.longitude != null ? Number(row.longitude) : null,
    updatedAt: row.updated_at,
  };
}

export function createPreferenceRepository(db = { query }) {
  return {
    async findByUserId(userId) {
      const res = await db.query(
        `SELECT
           user_id, preferred_species, preferred_size, min_age_months, max_age_months,
           living_environment, activity_level, has_other_pets, has_dogs, has_cats,
           has_children, pet_experience, preferred_distance_km, area_label,
           CASE WHEN location IS NOT NULL THEN ST_Y(location::geometry) ELSE NULL END AS latitude,
           CASE WHEN location IS NOT NULL THEN ST_X(location::geometry) ELSE NULL END AS longitude,
           updated_at
         FROM adopter_preferences
         WHERE user_id = $1`,
        [userId]
      );
      return mapPreferenceRow(res.rows[0] || null);
    },

    async upsertForUser(userId, prefs) {
      const hasCoords =
        Number.isFinite(Number(prefs.latitude)) && Number.isFinite(Number(prefs.longitude));
      const res = await db.query(
        `INSERT INTO adopter_preferences (
           user_id, preferred_species, preferred_size, min_age_months, max_age_months,
           living_environment, activity_level, has_other_pets, has_dogs, has_cats,
           has_children, pet_experience, preferred_distance_km, area_label, location, updated_at
         )
         VALUES (
           $1, $2, $3, $4, $5,
           $6, $7, $8, $9, $10,
           $11, $12, $13, $14,
           CASE WHEN $15::boolean THEN ST_SetSRID(ST_MakePoint($16, $17), 4326)::geography ELSE NULL END,
           NOW()
         )
         ON CONFLICT (user_id) DO UPDATE SET
           preferred_species = EXCLUDED.preferred_species,
           preferred_size = EXCLUDED.preferred_size,
           min_age_months = EXCLUDED.min_age_months,
           max_age_months = EXCLUDED.max_age_months,
           living_environment = EXCLUDED.living_environment,
           activity_level = EXCLUDED.activity_level,
           has_other_pets = EXCLUDED.has_other_pets,
           has_dogs = EXCLUDED.has_dogs,
           has_cats = EXCLUDED.has_cats,
           has_children = EXCLUDED.has_children,
           pet_experience = EXCLUDED.pet_experience,
           preferred_distance_km = EXCLUDED.preferred_distance_km,
           area_label = EXCLUDED.area_label,
           location = EXCLUDED.location,
           updated_at = NOW()
         RETURNING
           user_id, preferred_species, preferred_size, min_age_months, max_age_months,
           living_environment, activity_level, has_other_pets, has_dogs, has_cats,
           has_children, pet_experience, preferred_distance_km, area_label,
           CASE WHEN location IS NOT NULL THEN ST_Y(location::geometry) ELSE NULL END AS latitude,
           CASE WHEN location IS NOT NULL THEN ST_X(location::geometry) ELSE NULL END AS longitude,
           updated_at`,
        [
          userId,
          prefs.preferredSpecies || 'ANY',
          prefs.preferredSize || 'ANY',
          prefs.minAgeMonths ?? null,
          prefs.maxAgeMonths ?? null,
          prefs.livingEnvironment || 'ANY',
          prefs.activityLevel || 'MODERATE',
          Boolean(prefs.hasOtherPets || prefs.hasDogs || prefs.hasCats),
          Boolean(prefs.hasDogs),
          Boolean(prefs.hasCats),
          Boolean(prefs.hasChildren),
          prefs.petExperience || 'FIRST_TIME',
          Number(prefs.preferredDistanceKm || 25),
          prefs.areaLabel?.trim() || null,
          hasCoords,
          hasCoords ? Number(prefs.longitude) : 0,
          hasCoords ? Number(prefs.latitude) : 0,
        ]
      );
      return mapPreferenceRow(res.rows[0]);
    },

    async findAdoptionCandidates({ userLatitude, userLongitude, excludeUserId, limit = 80 }) {
      const hasCoords = Number.isFinite(userLatitude) && Number.isFinite(userLongitude);
      const params = [excludeUserId || null, limit];
      let distanceSelect = 'NULL::numeric AS distance_km';
      if (hasCoords) {
        params.push(userLongitude, userLatitude);
        distanceSelect = `ROUND((ST_Distance(
          a.public_location,
          ST_SetSRID(ST_MakePoint($3, $4), 4326)::geography
        ) / 1000.0)::numeric, 2) AS distance_km`;
      }

      const res = await db.query(
        `SELECT
           a.id, a.name, a.species, a.breed, a.age_months, a.gender, a.size, a.color,
           a.activity_level, a.good_with_dogs, a.good_with_cats, a.good_with_kids,
           a.vaccinated, a.sterilized, a.area_label, a.listing_type, a.status,
           a.created_by, a.created_at,
           u.full_name AS poster_name,
           u.role AS poster_role,
           ${distanceSelect},
           (SELECT image_url FROM animal_images ai
            WHERE ai.animal_id = a.id
            ORDER BY ai.is_primary DESC, ai.uploaded_at ASC
            LIMIT 1) AS primary_image_url
         FROM animals a
         JOIN users u ON u.id = a.created_by
         WHERE a.status = 'AVAILABLE'
           AND a.listing_type = 'ADOPTION'
           AND ($1::uuid IS NULL OR a.created_by <> $1::uuid)
         ORDER BY a.created_at DESC
         LIMIT $2`,
        params
      );
      return res.rows;
    },
  };
}

export const defaultPreferenceRepository = createPreferenceRepository();
