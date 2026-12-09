import crypto from 'node:crypto';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { createAuthMiddleware } from '../src/middleware/auth.js';
import { createAnimalService } from '../src/services/animalService.js';
import { createAuthService } from '../src/services/authService.js';

const VALID_PNG = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
  0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
]);

function createAiBackendHarness(analyzeImageFn) {
  const users = new Map();
  const animals = new Map();
  const images = [];

  const userRepo = {
    async findByEmail(email) {
      for (const u of users.values()) if (u.email === email.toLowerCase()) return u;
      return null;
    },
    async findById(id) {
      return users.get(id) || null;
    },
    async create({ fullName, email, passwordHash, role, verificationStatus }) {
      const u = {
        id: crypto.randomUUID(),
        full_name: fullName,
        email: email.toLowerCase(),
        password_hash: passwordHash,
        role,
        verification_status: verificationStatus,
        is_email_verified: true,
        account_status: 'ACTIVE',
        token_version: 1,
        created_at: new Date().toISOString(),
      };
      users.set(u.id, u);
      return u;
    },
  };

  const tokenRepo = {
    async createEmailVerificationToken() {},
    async createRefreshToken() {},
    async isAccessTokenRevoked() { return false; },
  };

  const animalRepo = {
    async create(data) {
      const id = crypto.randomUUID();
      const row = {
        id,
        ...data,
        temperament: [],
        public_latitude: data.publicLatitude,
        public_longitude: data.publicLongitude,
        area_label: data.areaLabel,
        listing_type: data.listingType,
        status: 'AVAILABLE',
        created_by: data.createdBy,
        version: 0,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };
      animals.set(id, row);
      return { ...row, poster_full_name: 'Tester', poster_role: 'USER', poster_verification_status: 'UNVERIFIED', images: [] };
    },
    async findRawById(id) {
      return animals.get(id) || null;
    },
    async countImages(animalId) {
      return images.filter((i) => i.animal_id === animalId).length;
    },
    async addImages(animalId, items) {
      return items.map((item, idx) => {
        const rec = {
          id: crypto.randomUUID(),
          animal_id: animalId,
          image_url: item.url,
          is_primary: idx === 0,
          ai_species_suggestion: item.aiSpeciesSuggestion,
          ai_confidence: item.aiConfidence,
          quality_acceptable: item.qualityAcceptable,
          quality_message: item.qualityMessage,
          uploaded_at: new Date().toISOString(),
        };
        images.push(rec);
        return rec;
      });
    },
  };

  const authService = createAuthService({
    userRepo,
    tokenRepo,
    mailService: { async sendVerificationEmail() {} },
    runTransaction: async (fn) => fn({}),
  });
  const animalService = createAnimalService({
    animalRepo,
    uploadImage: async ({ ownerId, ext }) => ({
      objectKey: `animals/${ownerId}/mock.${ext}`,
      url: `http://localhost:9000/pawconnect-media/animals/${ownerId}/mock.${ext}`,
    }),
    deleteImageObject: async () => {},
    analyzeImage: analyzeImageFn,
  });
  const { authenticateJwt } = createAuthMiddleware({ userRepo, tokenRepo });

  return createApp({
    authService,
    animalService,
    authMiddleware: authenticateJwt,
    authRateLimiter: (_req, _res, next) => next(),
  });
}

describe('Phase 4 Backend AI Integration & Graceful Fallback', () => {
  it('returns AI classification and quality analysis when AI service responds', async () => {
    const app = createAiBackendHarness(async () => ({
      aiAvailable: true,
      classification: { species: 'dog', confidence: 0.94, model: 'mobilenet_v3_large' },
      quality: { is_acceptable: true, blur_score: 120.4, brightness: 135.2, message: 'Image quality is acceptable' },
    }));

    const reg = await request(app).post('/api/v1/auth/register').send({
      fullName: 'AI Tester',
      email: 'ai@example.com',
      password: 'Password123!',
    });

    const res = await request(app)
      .post('/api/v1/animals/ai/analyze-image')
      .set('Authorization', `Bearer ${reg.body.accessToken}`)
      .attach('image', VALID_PNG, { filename: 'dog.png', contentType: 'image/png' });

    expect(res.status).toBe(200);
    expect(res.body.aiAvailable).toBe(true);
    expect(res.body.classification.species).toBe('dog');
    expect(res.body.quality.is_acceptable).toBe(true);
  });

  it('gracefully falls back when AI service is down and still completes listing + image upload', async () => {
    const app = createAiBackendHarness(async () => ({
      aiAvailable: false,
      classification: null,
      quality: null,
      fallbackReason: 'ECONNREFUSED',
    }));

    const reg = await request(app).post('/api/v1/auth/register').send({
      fullName: 'Fallback Tester',
      email: 'fallback@example.com',
      password: 'Password123!',
    });
    const token = reg.body.accessToken;

    const aiDownRes = await request(app)
      .post('/api/v1/animals/ai/analyze-image')
      .set('Authorization', `Bearer ${token}`)
      .attach('image', VALID_PNG, { filename: 'dog.png', contentType: 'image/png' });
    expect(aiDownRes.status).toBe(200);
    expect(aiDownRes.body.aiAvailable).toBe(false);

    const createRes = await request(app)
      .post('/api/v1/animals')
      .set('Authorization', `Bearer ${token}`)
      .send({
        species: 'DOG',
        description: 'Listing created cleanly while AI service is offline.',
        latitude: 26.9124,
        longitude: 75.7873,
        areaLabel: 'Jaipur',
        listingType: 'ADOPTION',
      });
    expect(createRes.status).toBe(201);

    const uploadRes = await request(app)
      .post(`/api/v1/animals/${createRes.body.animal.id}/images`)
      .set('Authorization', `Bearer ${token}`)
      .attach('images', VALID_PNG, { filename: 'dog.png', contentType: 'image/png' });
    expect(uploadRes.status).toBe(201);
    expect(uploadRes.body.images[0].aiSpeciesSuggestion).toBeNull();
  });
});
