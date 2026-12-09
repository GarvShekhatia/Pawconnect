import crypto from 'node:crypto';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { pool } from '../src/config/db.js';
import { createAnimalService } from '../src/services/animalService.js';
import { createLostFoundService } from '../src/services/lostFoundService.js';
import { signAccessToken } from '../src/utils/jwt.js';

const TINY_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+X2ZkAAAAASUVORK5CYII=',
  'base64'
);

describe('Phase 7 Embeddings (DINOv2-Small default), Same-Model Enforcement, & Duplicate Detection', () => {
  it('stores 384-dim DINOv2 embeddings, detects duplicates, ranks lost/found matches, refuses mixed models (409), and falls back offline', async () => {
    const dinoVec = Array.from({ length: 384 }, (_, idx) => (idx === 0 ? 1 : 0));

    const animalService = createAnimalService({
      uploadImage: async ({ folder, ownerId, ext }) => ({
        objectKey: `${folder}/${ownerId}/test.${ext}`,
        url: `http://localhost:9000/pawconnect-media/${folder}/${ownerId}/test.${ext}`,
      }),
      deleteImageObject: async () => {},
      analyzeImage: async () => ({
        aiAvailable: true,
        classification: { species: 'dog', confidence: 0.91 },
        quality: { is_acceptable: true, message: 'Image quality is acceptable' },
      }),
      generateEmbedding: async () => ({
        aiAvailable: true,
        embedding: dinoVec,
        dimension: 384,
        model: 'dinov2-small',
        version: 'v1',
      }),
      detectDuplicates: async ({ candidates }) => ({
        aiAvailable: true,
        model: 'dinov2-small',
        version: 'v1',
        potentialDuplicates: candidates.map((c) => ({
          animal_id: c.animal_id,
          similarity_score: 0.89,
          visual_similarity: 0.96,
          reasons: ['Visual similarity score: 96%', 'Reported within 0.3 km'],
        })),
      }),
    });

    const lostFoundService = createLostFoundService({
      uploadImage: async ({ folder, ownerId, ext }) => ({
        objectKey: `${folder}/${ownerId}/lf.${ext}`,
        url: `http://localhost:9000/pawconnect-media/${folder}/${ownerId}/lf.${ext}`,
      }),
      deleteImageObject: async () => {},
      generateEmbedding: async () => ({
        aiAvailable: true,
        embedding: dinoVec,
        dimension: 384,
        model: 'dinov2-small',
        version: 'v1',
      }),
      matchLostFound: async ({ candidates }) => ({
        aiAvailable: true,
        model: 'dinov2-small',
        version: 'v1',
        matches: candidates.map((c) => ({
          animal_id: c.animal_id,
          report_id: c.report_id,
          visual_similarity: 0.92,
          combined_score: 0.9,
          score_label: 'Model similarity score (not identity probability)',
          explanation: 'Visual similarity score: 92% · ~0.2 km apart',
        })),
      }),
    });

    const app = createApp({
      authRateLimiter: (_req, _res, next) => next(),
      animalService,
      lostFoundService,
    });

    const createdUserIds = [];
    const createdAnimalIds = [];

    const createTestUser = async (name) => {
      const email = `p7-${crypto.randomUUID().slice(0, 8)}@example.com`;
      const res = await pool.query(
        `INSERT INTO users (full_name, email, password_hash, role, city, is_email_verified)
         VALUES ($1, $2, 'hash', 'USER', 'Jaipur', TRUE)
         RETURNING id, full_name, email, role, account_status, token_version`,
        [name, email]
      );
      const user = res.rows[0];
      createdUserIds.push(user.id);
      return { user, token: signAccessToken(user).token };
    };

    try {
      const userA = await createTestUser('Poster One');
      const userB = await createTestUser('Poster Two');

      // 1. User A creates dog listing and uploads photo -> stores 384-dim dinov2-small embedding
      const createA = await request(app)
        .post('/api/v1/animals')
        .set('Authorization', `Bearer ${userA.token}`)
        .send({
          name: 'Brownie',
          species: 'DOG',
          color: 'Brown',
          description: 'Friendly brown stray dog spotted near Central Park Jaipur.',
          latitude: 26.905,
          longitude: 75.806,
          areaLabel: 'Central Park, Jaipur',
          listingType: 'RESCUE',
        });
      expect(createA.status).toBe(201);
      const animalAId = createA.body.animal.id;
      createdAnimalIds.push(animalAId);

      const upA = await request(app)
        .post(`/api/v1/animals/${animalAId}/images`)
        .set('Authorization', `Bearer ${userA.token}`)
        .attach('images', TINY_PNG, { filename: 'brownie.png', contentType: 'image/png' });
      expect(upA.status).toBe(201);

      const embRows = await pool.query(
        'SELECT dimension, embedding_model, embedding_version FROM animal_embeddings WHERE animal_id = $1',
        [animalAId]
      );
      expect(embRows.rows).toHaveLength(1);
      expect(embRows.rows[0].dimension).toBe(384);
      expect(embRows.rows[0].embedding_model).toBe('dinov2-small');
      expect(embRows.rows[0].embedding_version).toBe('v1');

      // 2. Duplicate check near Central Park -> detects animalAId
      const dupRes = await request(app)
        .post('/api/v1/animals/check-duplicates')
        .set('Authorization', `Bearer ${userB.token}`)
        .field('species', 'DOG')
        .field('color', 'Brown')
        .field('description', 'Brown injured dog spotted near Central Park')
        .field('latitude', '26.9052')
        .field('longitude', '75.8061')
        .attach('image', TINY_PNG, { filename: 'query.png', contentType: 'image/png' });
      expect(dupRes.status).toBe(200);
      expect(dupRes.body.aiAvailable).toBe(true);
      expect(dupRes.body.potentialDuplicates.some((d) => d.animalId === animalAId)).toBe(true);

      // 3. Legacy model in DB vs dinov2-small query -> refuses mixed comparison with 409 Conflict
      await pool.query(
        `UPDATE animal_embeddings
         SET embedding_model = 'mobilenet-v3-large', dimension = 960
         WHERE animal_id = $1`,
        [animalAId]
      );

      const mixedDup = await request(app)
        .post('/api/v1/animals/check-duplicates')
        .set('Authorization', `Bearer ${userB.token}`)
        .field('species', 'DOG')
        .field('color', 'Brown')
        .field('description', 'Mixed model check')
        .field('latitude', '26.9052')
        .field('longitude', '75.8061')
        .attach('image', TINY_PNG, { filename: 'query.png', contentType: 'image/png' });
      expect(mixedDup.status).toBe(409);
      expect(mixedDup.body.message).toMatch(/reembed_images\.js/i);

      await pool.query(
        `UPDATE animal_embeddings
         SET embedding_model = 'dinov2-small', dimension = 384
         WHERE animal_id = $1`,
        [animalAId]
      );

      // 4. Lost & Found matching with dinov2-small + mixed-model rejection
      const lostRes = await request(app)
        .post('/api/v1/lost-found')
        .set('Authorization', `Bearer ${userA.token}`)
        .send({
          reportType: 'LOST',
          name: 'Rocky',
          species: 'DOG',
          color: 'Brown',
          eventTimestamp: '2026-12-08T10:00:00Z',
          latitude: 26.905,
          longitude: 75.806,
          areaLabel: 'Central Park, Jaipur',
          distinguishingFeatures: 'Brown coat with white spot on chest.',
        });
      expect(lostRes.status).toBe(201);
      createdAnimalIds.push(lostRes.body.report.animalId);
      await request(app)
        .post(`/api/v1/lost-found/${lostRes.body.report.id}/images`)
        .set('Authorization', `Bearer ${userA.token}`)
        .attach('images', TINY_PNG, { filename: 'lost.png', contentType: 'image/png' });

      const foundRes = await request(app)
        .post('/api/v1/lost-found')
        .set('Authorization', `Bearer ${userB.token}`)
        .send({
          reportType: 'FOUND',
          species: 'DOG',
          color: 'Brown',
          eventTimestamp: '2026-12-08T14:00:00Z',
          latitude: 26.906,
          longitude: 75.807,
          areaLabel: 'Tilak Nagar, Jaipur',
          distinguishingFeatures: 'Friendly brown dog with white chest spot.',
        });
      expect(foundRes.status).toBe(201);
      createdAnimalIds.push(foundRes.body.report.animalId);

      const matchesRes = await request(app).get(
        `/api/v1/lost-found/${foundRes.body.report.id}/matches`
      );
      expect(matchesRes.status).toBe(200);
      expect(matchesRes.body.aiAvailable).toBe(true);
      const matched = matchesRes.body.items.find((m) => m.id === lostRes.body.report.id);
      expect(matched).toBeDefined();
      expect(matched.visualSimilarity).toBe(0.92);

      // Simulate Found report stored with old mobilenet-v3-large while Lost has dinov2-small -> 409
      await request(app)
        .post(`/api/v1/lost-found/${foundRes.body.report.id}/images`)
        .set('Authorization', `Bearer ${userB.token}`)
        .attach('images', TINY_PNG, { filename: 'found.png', contentType: 'image/png' });
      await pool.query(
        `UPDATE animal_embeddings SET embedding_model = 'mobilenet-v3-large' WHERE animal_id = $1`,
        [foundRes.body.report.animalId]
      );
      const mixedLf = await request(app).get(
        `/api/v1/lost-found/${foundRes.body.report.id}/matches`
      );
      expect(mixedLf.status).toBe(409);

      await pool.query(
        `UPDATE animal_embeddings SET embedding_model = 'dinov2-small' WHERE animal_id = $1`,
        [foundRes.body.report.animalId]
      );

      // 5. Graceful fallback when AI is unreachable
      const offlineAnimalService = createAnimalService({
        generateEmbedding: async () => ({ aiAvailable: false, embedding: null }),
        detectDuplicates: async () => ({ aiAvailable: false, potentialDuplicates: [] }),
      });
      const offlineApp = createApp({
        authRateLimiter: (_req, _res, next) => next(),
        animalService: offlineAnimalService,
      });
      const offlineDup = await request(offlineApp)
        .post('/api/v1/animals/check-duplicates')
        .set('Authorization', `Bearer ${userB.token}`)
        .send({
          species: 'DOG',
          color: 'Brown',
          description: 'Offline duplicate probe',
          latitude: 26.905,
          longitude: 75.806,
        });
      expect(offlineDup.status).toBe(200);
      expect(offlineDup.body.aiAvailable).toBe(false);
    } finally {
      vi.restoreAllMocks();
      for (const aId of createdAnimalIds) {
        await pool.query('DELETE FROM animals WHERE id = $1', [aId]).catch(() => {});
      }
      for (const uId of createdUserIds) {
        await pool.query('DELETE FROM users WHERE id = $1', [uId]).catch(() => {});
      }
    }
  });
});
