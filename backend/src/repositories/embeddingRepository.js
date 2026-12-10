import { query, withTransaction } from '../config/db.js';

export function createEmbeddingRepository(db = { query, withTransaction }) {
  return {
    async saveImageEmbedding({ animalId, imageId, model, version = 'v1', dimension, vector }) {
      if (!animalId || !imageId || !Array.isArray(vector) || vector.length === 0) {
        return null;
      }
      const res = await db.query(
        `INSERT INTO animal_embeddings (
           animal_id, image_id, embedding_model, embedding_version, dimension, embedding_vector
         )
         VALUES ($1, $2, $3, $4, $5, $6::double precision[])
         ON CONFLICT (image_id, embedding_model, embedding_version) DO UPDATE SET
           embedding_vector = EXCLUDED.embedding_vector,
           dimension = EXCLUDED.dimension
         RETURNING id`,
        [animalId, imageId, model, version, dimension, vector]
      );
      return res.rows[0] || null;
    },

    async getPrimaryEmbeddingForAnimal(animalId) {
      const res = await db.query(
        `SELECT ae.embedding_model, ae.embedding_version, ae.embedding_vector
         FROM animal_embeddings ae
         JOIN animal_images ai ON ai.id = ae.image_id
         WHERE ae.animal_id = $1
         ORDER BY ai.is_primary DESC, ae.created_at DESC
         LIMIT 1`,
        [animalId]
      );
      return res.rows[0] || null;
    },

    async getEmbeddingsMapForAnimals(animalIds = []) {
      if (!animalIds.length) return new Map();
      const res = await db.query(
        `SELECT DISTINCT ON (ae.animal_id)
           ae.animal_id, ae.embedding_model, ae.embedding_version, ae.embedding_vector
         FROM animal_embeddings ae
         JOIN animal_images ai ON ai.id = ae.image_id
         WHERE ae.animal_id = ANY($1::uuid[])
         ORDER BY ae.animal_id, ai.is_primary DESC, ae.created_at DESC`,
        [animalIds]
      );
      const map = new Map();
      for (const row of res.rows) {
        map.set(row.animal_id, {
          embedding: row.embedding_vector,
          model: row.embedding_model,
          version: row.embedding_version,
        });
      }
      return map;
    },

    async findNearbyAnimalCandidates({
      species,
      latitude,
      longitude,
      radiusMeters = 5000,
      excludeAnimalId = null,
    }) {
      const params = [longitude, latitude, radiusMeters, species];
      let excludeClause = '';
      if (excludeAnimalId) {
        params.push(excludeAnimalId);
        excludeClause = `AND a.id <> $${params.length}`;
      }

      const res = await db.query(
        `SELECT
           a.id, a.name, a.species, a.breed, a.color, a.description,
           a.listing_type, a.area_label, a.created_by, a.created_at,
           u.full_name AS poster_name,
           ROUND(ST_Distance(
             a.public_location,
             ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography
           )::numeric, 1) AS distance_meters,
           img.image_url AS primary_image_url,
           ARRAY(
             SELECT ai_h.image_sha256
             FROM animal_images ai_h
             WHERE ai_h.animal_id = a.id AND ai_h.image_sha256 IS NOT NULL
           ) AS image_hashes,
           emb.embedding_model,
           emb.embedding_version,
           emb.embedding_vector
         FROM animals a
         JOIN users u ON u.id = a.created_by
         LEFT JOIN LATERAL (
           SELECT image_url FROM animal_images ai
           WHERE ai.animal_id = a.id
           ORDER BY ai.is_primary DESC, ai.uploaded_at ASC
           LIMIT 1
         ) img ON TRUE
         LEFT JOIN LATERAL (
           SELECT ae.embedding_model, ae.embedding_version, ae.embedding_vector FROM animal_embeddings ae
           JOIN animal_images ai2 ON ai2.id = ae.image_id
           WHERE ae.animal_id = a.id
           ORDER BY ai2.is_primary DESC, ae.created_at DESC
           LIMIT 1
         ) emb ON TRUE
         WHERE a.status IN ('AVAILABLE', 'PENDING')
           AND (a.species = $4 OR a.species = 'UNKNOWN' OR $4 = 'UNKNOWN')
           AND ST_DWithin(
             a.public_location,
             ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography,
             $3
           )
           ${excludeClause}
         ORDER BY distance_meters ASC, a.created_at DESC
         LIMIT 25`,
        params
      );
      return res.rows;
    },
  };
}

export const defaultEmbeddingRepository = createEmbeddingRepository();
