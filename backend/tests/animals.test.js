import crypto from 'node:crypto';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { pool } from '../src/config/db.js';
import { createAuthMiddleware } from '../src/middleware/auth.js';
import { createAnimalRepository } from '../src/repositories/animalRepository.js';
import { createAnimalService } from '../src/services/animalService.js';
import { createAuthService } from '../src/services/authService.js';
import { approximateCoordinates } from '../src/utils/geoPrivacy.js';

function createAnimalTestHarness() {
  const users = new Map();
  const animals = new Map();
  const images = new Map();
  const saved = new Set();
  const reports = [];
  const refreshTokens = new Map();
  const revokedJtis = new Set();

  const userRepo = {
    async findByEmail(email) {
      const target = email.trim().toLowerCase();
      for (const u of users.values()) if (u.email === target) return u;
      return null;
    },
    async findById(id) {
      return users.get(id) || null;
    },
    async create({ fullName, email, passwordHash, city, phone, role, verificationStatus }) {
      const u = {
        id: crypto.randomUUID(),
        full_name: fullName,
        email: email.trim().toLowerCase(),
        password_hash: passwordHash,
        city: city || null,
        phone: phone || null,
        profile_image_url: null,
        role,
        verification_status: verificationStatus,
        is_email_verified: true,
        is_phone_verified: false,
        account_status: 'ACTIVE',
        token_version: 1,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };
      users.set(u.id, u);
      return u;
    },
  };

  const tokenRepo = {
    async createEmailVerificationToken() {},
    async createRefreshToken({ userId, tokenHash, expiresAt }) {
      refreshTokens.set(tokenHash, { id: crypto.randomUUID(), user_id: userId, expires_at: expiresAt });
    },
    async revokeAccessToken({ jti }) {
      revokedJtis.add(jti);
    },
    async isAccessTokenRevoked(jti) {
      return revokedJtis.has(jti);
    },
  };

  const animalRepo = {
    async create(data) {
      const id = crypto.randomUUID();
      const row = {
        id,
        name: data.name || null,
        species: data.species,
        breed: data.breed || 'Unknown',
        age_months: data.ageMonths ?? null,
        gender: data.gender || 'UNKNOWN',
        size: data.size || 'UNKNOWN',
        color: data.color || 'Unknown',
        description: data.description,
        health_status: data.healthStatus || 'Unknown',
        vaccinated: data.vaccinated || 'UNKNOWN',
        dewormed: data.dewormed || 'UNKNOWN',
        sterilized: data.sterilized || 'UNKNOWN',
        temperament: data.temperament || [],
        activity_level: data.activityLevel || 'UNKNOWN',
        good_with_dogs: data.goodWithDogs || 'UNKNOWN',
        good_with_cats: data.goodWithCats || 'UNKNOWN',
        good_with_kids: data.goodWithKids || 'UNKNOWN',
        exact_latitude: data.exactLatitude,
        exact_longitude: data.exactLongitude,
        public_latitude: data.publicLatitude,
        public_longitude: data.publicLongitude,
        area_label: data.areaLabel,
        listing_type: data.listingType,
        status: data.status || 'AVAILABLE',
        created_by: data.createdBy,
        version: 0,
        archived_at: null,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };
      animals.set(id, row);
      return this.findByIdWithDetails(id, data.createdBy);
    },
    async findRawById(id) {
      return animals.get(id) || null;
    },
    async findByIdWithDetails(id, viewerId = null) {
      const a = animals.get(id);
      if (!a) return null;
      const poster = users.get(a.created_by);
      const imgs = [...images.values()].filter((img) => img.animal_id === id);
      return {
        ...a,
        poster_full_name: poster?.full_name || 'User',
        poster_profile_image_url: null,
        poster_city: poster?.city || null,
        poster_role: poster?.role || 'USER',
        poster_verification_status: poster?.verification_status || 'UNVERIFIED',
        is_saved: viewerId ? saved.has(`${viewerId}:${id}`) : false,
        images: imgs,
      };
    },
    async update(id, data, viewerId) {
      const a = animals.get(id);
      if (!a) return null;
      Object.assign(a, {
        ...(data.name !== undefined ? { name: data.name } : {}),
        ...(data.description !== undefined ? { description: data.description } : {}),
        ...(data.publicLatitude !== undefined ? { public_latitude: data.publicLatitude, public_longitude: data.publicLongitude } : {}),
        version: a.version + 1,
      });
      return this.findByIdWithDetails(id, viewerId);
    },
    async updateStatus(id, status, viewerId) {
      const a = animals.get(id);
      if (!a) return null;
      a.status = status;
      a.archived_at = status === 'ARCHIVED' ? new Date().toISOString() : null;
      return this.findByIdWithDetails(id, viewerId);
    },
    async countImages(animalId) {
      return [...images.values()].filter((img) => img.animal_id === animalId).length;
    },
    async addImages(animalId, items) {
      let hasPrimary = [...images.values()].some((i) => i.animal_id === animalId && i.is_primary);
      return items.map((item) => {
        const rec = {
          id: crypto.randomUUID(),
          animal_id: animalId,
          object_key: item.objectKey,
          image_url: item.url,
          is_primary: !hasPrimary,
          uploaded_at: new Date().toISOString(),
        };
        hasPrimary = true;
        images.set(rec.id, rec);
        return rec;
      });
    },
  };

  const savedRepo = {
    async save(userId, animalId) {
      saved.add(`${userId}:${animalId}`);
    },
    async unsave(userId, animalId) {
      saved.delete(`${userId}:${animalId}`);
    },
    async findByUser(userId) {
      const items = [];
      for (const key of saved) {
        const [uId, aId] = key.split(':');
        if (uId === userId) {
          const detail = await animalRepo.findByIdWithDetails(aId, userId);
          if (detail) items.push(detail);
        }
      }
      return { items, pagination: { page: 1, limit: 12, total: items.length, totalPages: 1 } };
    },
  };

  const reportRepo = {
    async createListingReport({ reporterId, animalId, reason, description }) {
      const dup = reports.find(
        (r) => r.reporter_id === reporterId && r.animal_id === animalId && r.status === 'OPEN'
      );
      if (dup) {
        const err = new Error('Duplicate open report');
        err.status = 409;
        throw err;
      }
      const rec = {
        id: crypto.randomUUID(),
        reporter_id: reporterId,
        animal_id: animalId,
        reason,
        description,
        status: 'OPEN',
        created_at: new Date().toISOString(),
      };
      reports.push(rec);
      return rec;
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
    savedRepo,
    reportRepo,
    uploadImage: async ({ ownerId, ext }) => ({
      objectKey: `animals/${ownerId}/${crypto.randomUUID()}.${ext}`,
      url: `http://localhost:9000/pawconnect-media/animals/${ownerId}/img.${ext}`,
    }),
    deleteImageObject: async () => {},
  });
  const { authenticateJwt, optionalAuth } = createAuthMiddleware({ userRepo, tokenRepo });

  const app = createApp({
    authService,
    animalService,
    authMiddleware: authenticateJwt,
    optionalAuthMiddleware: optionalAuth,
    authRateLimiter: (_req, _res, next) => next(),
  });

  return { app, animals };
}

const VALID_PNG = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
  0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
]);

describe('Phase 2B Listings, Privacy, Ownership, and Bad Uploads', () => {
  it('approximates public coordinates on the server and hides exact location', () => {
    const exact = { latitude: 26.9124, longitude: 75.7873 };
    const approx = approximateCoordinates(exact.latitude, exact.longitude, 'seed-1');
    expect(approx.latitude).not.toBe(exact.latitude);
    expect(approx.longitude).not.toBe(exact.longitude);
    expect(Math.abs(approx.latitude - exact.latitude)).toBeLessThan(0.01);
    expect(Math.abs(approx.longitude - exact.longitude)).toBeLessThan(0.01);
  });

  it('enforces ownership checks on edit, archive, and image uploads', async () => {
    const { app, animals } = createAnimalTestHarness();

    const ownerReg = await request(app).post('/api/v1/auth/register').send({
      fullName: 'Owner',
      email: 'owner@example.com',
      password: 'Password123!',
    });
    const otherReg = await request(app).post('/api/v1/auth/register').send({
      fullName: 'Stranger',
      email: 'stranger@example.com',
      password: 'Password123!',
    });

    const createRes = await request(app)
      .post('/api/v1/animals')
      .set('Authorization', `Bearer ${ownerReg.body.accessToken}`)
      .send({
        name: null,
        species: 'DOG',
        breed: 'Unknown',
        ageMonths: null,
        gender: 'UNKNOWN',
        size: 'MEDIUM',
        color: 'Brown',
        description: 'Friendly community dog spotted near Vaishali Nagar park.',
        latitude: 26.9124,
        longitude: 75.7873,
        areaLabel: 'Vaishali Nagar, Jaipur',
        listingType: 'ADOPTION',
      });

    expect(createRes.status).toBe(201);
    const animalId = createRes.body.animal.id;
    const raw = animals.get(animalId);
    expect(createRes.body.animal.location.latitude).not.toBe(raw.exact_latitude);
    expect(createRes.body.animal.exact_location).toBeUndefined();

    const nonOwnerEdit = await request(app)
      .put(`/api/v1/animals/${animalId}`)
      .set('Authorization', `Bearer ${otherReg.body.accessToken}`)
      .send({ description: 'Trying to hijack listing description' });
    expect(nonOwnerEdit.status).toBe(403);

    const nonOwnerArchive = await request(app)
      .delete(`/api/v1/animals/${animalId}`)
      .set('Authorization', `Bearer ${otherReg.body.accessToken}`);
    expect(nonOwnerArchive.status).toBe(403);

    const nonOwnerUpload = await request(app)
      .post(`/api/v1/animals/${animalId}/images`)
      .set('Authorization', `Bearer ${otherReg.body.accessToken}`)
      .attach('images', VALID_PNG, { filename: 'dog.png', contentType: 'image/png' });
    expect(nonOwnerUpload.status).toBe(403);
  });

  it('rejects spoofed image content, oversized uploads (>5MB), and >6 images', async () => {
    const { app } = createAnimalTestHarness();

    const ownerReg = await request(app).post('/api/v1/auth/register').send({
      fullName: 'Uploader',
      email: 'uploader@example.com',
      password: 'Password123!',
    });
    const token = ownerReg.body.accessToken;

    const createRes = await request(app)
      .post('/api/v1/animals')
      .set('Authorization', `Bearer ${token}`)
      .send({
        species: 'CAT',
        description: 'Shy calico kitten looking for a calm indoor home.',
        latitude: 26.915,
        longitude: 75.79,
        areaLabel: 'C-Scheme, Jaipur',
        listingType: 'FOSTER',
      });
    const animalId = createRes.body.animal.id;

    const spoofed = await request(app)
      .post(`/api/v1/animals/${animalId}/images`)
      .set('Authorization', `Bearer ${token}`)
      .attach('images', Buffer.from('plain text masquerading as jpeg'), {
        filename: 'fake.jpg',
        contentType: 'image/jpeg',
      });
    expect(spoofed.status).toBe(400);

    const oversizedBuffer = Buffer.alloc(5 * 1024 * 1024 + 100);
    VALID_PNG.copy(oversizedBuffer);
    const oversized = await request(app)
      .post(`/api/v1/animals/${animalId}/images`)
      .set('Authorization', `Bearer ${token}`)
      .attach('images', oversizedBuffer, {
        filename: 'huge.png',
        contentType: 'image/png',
      });
    expect(oversized.status).toBe(400);
    expect(oversized.body.message).toMatch(/size limit/i);

    const batch4 = await request(app)
      .post(`/api/v1/animals/${animalId}/images`)
      .set('Authorization', `Bearer ${token}`)
      .attach('images', VALID_PNG, { filename: '1.png', contentType: 'image/png' })
      .attach('images', VALID_PNG, { filename: '2.png', contentType: 'image/png' })
      .attach('images', VALID_PNG, { filename: '3.png', contentType: 'image/png' })
      .attach('images', VALID_PNG, { filename: '4.png', contentType: 'image/png' });
    expect(batch4.status).toBe(201);

    const batch3Overflow = await request(app)
      .post(`/api/v1/animals/${animalId}/images`)
      .set('Authorization', `Bearer ${token}`)
      .attach('images', VALID_PNG, { filename: '5.png', contentType: 'image/png' })
      .attach('images', VALID_PNG, { filename: '6.png', contentType: 'image/png' })
      .attach('images', VALID_PNG, { filename: '7.png', contentType: 'image/png' });
    expect(batch3Overflow.status).toBe(400);
    expect(batch3Overflow.body.message).toMatch(/at most 6/i);
  });

  it('supports saving animals and rejects self-reporting or duplicate open reports', async () => {
    const { app } = createAnimalTestHarness();
    const owner = await request(app).post('/api/v1/auth/register').send({
      fullName: 'Poster',
      email: 'poster@example.com',
      password: 'Password123!',
    });
    const viewer = await request(app).post('/api/v1/auth/register').send({
      fullName: 'Viewer',
      email: 'viewer@example.com',
      password: 'Password123!',
    });

    const created = await request(app)
      .post('/api/v1/animals')
      .set('Authorization', `Bearer ${owner.body.accessToken}`)
      .send({
        species: 'DOG',
        description: 'Lost golden retriever wearing a blue collar.',
        latitude: 26.9124,
        longitude: 75.7873,
        areaLabel: 'MI Road, Jaipur',
        listingType: 'LOST',
      });
    const id = created.body.animal.id;

    const saveRes = await request(app)
      .post(`/api/v1/users/me/saved-animals/${id}`)
      .set('Authorization', `Bearer ${viewer.body.accessToken}`);
    expect(saveRes.status).toBe(200);

    const listSaved = await request(app)
      .get('/api/v1/users/me/saved-animals')
      .set('Authorization', `Bearer ${viewer.body.accessToken}`);
    expect(listSaved.body.items).toHaveLength(1);

    const selfReport = await request(app)
      .post(`/api/v1/animals/${id}/report`)
      .set('Authorization', `Bearer ${owner.body.accessToken}`)
      .send({ reason: 'Spam' });
    expect(selfReport.status).toBe(400);

    const validReport = await request(app)
      .post(`/api/v1/animals/${id}/report`)
      .set('Authorization', `Bearer ${viewer.body.accessToken}`)
      .send({ reason: 'Suspicious listing' });
    expect(validReport.status).toBe(201);

    const dupReport = await request(app)
      .post(`/api/v1/animals/${id}/report`)
      .set('Authorization', `Bearer ${viewer.body.accessToken}`)
      .send({ reason: 'Duplicate report' });
    expect(dupReport.status).toBe(409);
  });

  it('executes real PostGIS ST_DWithin radius queries (500 m vs 5 km vs 25 km)', async () => {
    const repo = createAnimalRepository();
    const email = `postgis-${crypto.randomUUID().slice(0, 8)}@example.com`;
    let testUserId = null;
    const createdAnimalIds = [];

    try {
      const userRes = await pool.query(
        `INSERT INTO users (full_name, email, password_hash, role)
         VALUES ('Geo Tester', $1, 'hash', 'USER')
         RETURNING id`,
        [email]
      );
      testUserId = userRes.rows[0].id;

      // Center: MI Road, Jaipur (26.9124, 75.7873)
      // Near point (~150 m away): 26.9136, 75.7880
      // Mid point (~2.5 km away): 26.9349, 75.7873
      // Far point (~40 km away): 27.2720, 75.7873
      const near = await repo.create({
        name: 'NearPup',
        species: 'DOG',
        description: 'Found very close to MI Road center point.',
        exactLatitude: 26.9136,
        exactLongitude: 75.788,
        publicLatitude: 26.9168,
        publicLongitude: 75.7895,
        areaLabel: 'MI Road, Jaipur',
        listingType: 'FOUND',
        createdBy: testUserId,
      });
      createdAnimalIds.push(near.id);

      const mid = await repo.create({
        name: 'MidCat',
        species: 'CAT',
        description: 'Adoptable cat about 2.5 km north in Bani Park.',
        exactLatitude: 26.9349,
        exactLongitude: 75.7873,
        publicLatitude: 26.9381,
        publicLongitude: 75.7891,
        areaLabel: 'Bani Park, Jaipur',
        listingType: 'ADOPTION',
        createdBy: testUserId,
      });
      createdAnimalIds.push(mid.id);

      const far = await repo.create({
        name: 'FarDog',
        species: 'DOG',
        description: 'Rescue needed 40 km outside central Jaipur.',
        exactLatitude: 27.272,
        exactLongitude: 75.7873,
        publicLatitude: 27.275,
        publicLongitude: 75.789,
        areaLabel: 'Chomu Highway',
        listingType: 'RESCUE',
        createdBy: testUserId,
      });
      createdAnimalIds.push(far.id);

      const res500m = await repo.findMany({
        latitude: 26.9124,
        longitude: 75.7873,
        radius: 500,
        createdBy: testUserId,
      });
      expect(res500m.items.map((i) => i.name)).toEqual(['NearPup']);

      const res5km = await repo.findMany({
        latitude: 26.9124,
        longitude: 75.7873,
        radius: 5000,
        createdBy: testUserId,
      });
      expect(res5km.items.map((i) => i.name)).toContain('NearPup');
      expect(res5km.items.map((i) => i.name)).toContain('MidCat');
      expect(res5km.items.map((i) => i.name)).not.toContain('FarDog');

      const res25km = await repo.findMany({
        latitude: 26.9124,
        longitude: 75.7873,
        radius: 25000,
        createdBy: testUserId,
      });
      expect(res25km.items.map((i) => i.name)).not.toContain('FarDog');
    } finally {
      for (const id of createdAnimalIds) {
        await pool.query('DELETE FROM animals WHERE id = $1', [id]).catch(() => {});
      }
      if (testUserId) {
        await pool.query('DELETE FROM users WHERE id = $1', [testUserId]).catch(() => {});
      }
    }
  });
});
