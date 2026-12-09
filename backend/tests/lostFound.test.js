import crypto from 'node:crypto';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { pool } from '../src/config/db.js';
import { createEmbeddingRepository } from '../src/repositories/embeddingRepository.js';
import { createPreferenceRepository } from '../src/repositories/preferenceRepository.js';
import { signAccessToken } from '../src/utils/jwt.js';

const TINY_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+X2ZkAAAAASUVORK5CYII=',
  'base64'
);

describe('Phase 5c Lost & Found System (Real PostgreSQL + MinIO)', () => {
  it('creates LOST & FOUND reports, protects exact coordinates, uploads photos, finds nearby candidates, and marks REUNITED', async () => {
    const app = createApp({ authRateLimiter: (_req, _res, next) => next() });
    const createdUserIds = [];
    const createdAnimalIds = [];

    const createTestUser = async (name) => {
      const email = `p5c-${crypto.randomUUID().slice(0, 8)}@example.com`;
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
      const owner = await createTestUser('Lost Pet Owner');
      const finder = await createTestUser('Good Samaritan');
      const stranger = await createTestUser('Public Viewer');

      // 0. Invalid submission (short distinguishingFeatures, future date, string lat) -> 400 with fieldErrors
      const invalidRes = await request(app)
        .post('/api/v1/lost-found')
        .set('Authorization', `Bearer ${owner.token}`)
        .send({
          reportType: 'LOST',
          name: 'Bhuri',
          species: 'DOG',
          breed: 'indie',
          color: 'BnW',
          eventTimestamp: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
          latitude: '26.9124',
          longitude: 75.7873,
          areaLabel: 'cscheme jaipur',
          distinguishingFeatures: 'narangi',
          additionalObservations: 'sometibng',
        });
      expect(invalidRes.status).toBe(400);
      expect(invalidRes.body.message).toBe('Validation failed');
      expect(invalidRes.body.fieldErrors.distinguishingFeatures).toMatch(/min 10 chars/i);
      expect(invalidRes.body.fieldErrors.eventTimestamp).toMatch(/future/i);
      expect(invalidRes.body.fieldErrors.latitude).toMatch(/number/i);

      // 1. Create LOST report (valid, initially without photos)
      const lostRes = await request(app)
        .post('/api/v1/lost-found')
        .set('Authorization', `Bearer ${owner.token}`)
        .send({
          reportType: 'LOST',
          name: 'Coco',
          species: 'DOG',
          breed: 'Spitz Mix',
          color: 'White',
          eventTimestamp: '2026-12-08T10:30:00Z',
          latitude: 26.9124,
          longitude: 75.7873,
          areaLabel: 'C-Scheme, Jaipur',
          distinguishingFeatures: 'Red nylon collar and small notch on left ear.',
          additionalObservations: 'Friendly when called by name.',
        });
      expect(lostRes.status).toBe(201);
      const lostId = lostRes.body.report.id;
      const lostAnimalId = lostRes.body.report.animalId;
      createdAnimalIds.push(lostAnimalId);
      expect(lostRes.body.report.exactLocation).toBeDefined();

      // Upload image to lost report
      const upRes = await request(app)
        .post(`/api/v1/lost-found/${lostId}/images`)
        .set('Authorization', `Bearer ${owner.token}`)
        .attach('images', TINY_PNG, { filename: 'coco.png', contentType: 'image/png' });
      expect(upRes.status).toBe(201);
      expect(upRes.body.images).toHaveLength(1);

      // Public list & stranger detail strip exactLocation
      const pubList = await request(app).get('/api/v1/lost-found?reportType=LOST&species=DOG');
      expect(pubList.status).toBe(200);
      const listed = pubList.body.items.find((r) => r.id === lostId);
      expect(listed).toBeDefined();
      expect(listed.exactLocation).toBeUndefined();

      const strangerDetail = await request(app)
        .get(`/api/v1/lost-found/${lostId}`)
        .set('Authorization', `Bearer ${stranger.token}`);
      expect(strangerDetail.status).toBe(200);
      expect(strangerDetail.body.report.exactLocation).toBeUndefined();

      // 2. Finder creates nearby FOUND dog report -> triggers candidate match + notification
      const foundRes = await request(app)
        .post('/api/v1/lost-found')
        .set('Authorization', `Bearer ${finder.token}`)
        .send({
          reportType: 'FOUND',
          species: 'DOG',
          breed: 'Spitz',
          color: 'White',
          eventTimestamp: '2026-12-08T16:00:00Z',
          latitude: 26.914,
          longitude: 75.79,
          areaLabel: 'Civil Lines, Jaipur',
          distinguishingFeatures: 'Wearing red nylon collar, found near Central Park gate.',
        });
      expect(foundRes.status).toBe(201);
      const foundId = foundRes.body.report.id;
      const foundAnimalId = foundRes.body.report.animalId;
      createdAnimalIds.push(foundAnimalId);

      // Candidates endpoint ranks LOST candidate for FOUND report & keeps auto-reunite disabled
      const matchesRes = await request(app).get(`/api/v1/lost-found/${foundId}/matches`);
      expect(matchesRes.status).toBe(200);
      expect(matchesRes.body.disclaimer).toMatch(/never auto-reunites/i);
      expect(matchesRes.body.items.some((m) => m.id === lostId)).toBe(true);

      // 3. Ownership & REUNITED transitions
      const strangerUpdate = await request(app)
        .patch(`/api/v1/lost-found/${lostId}/status`)
        .set('Authorization', `Bearer ${stranger.token}`)
        .send({ status: 'REUNITED' });
      expect(strangerUpdate.status).toBe(403);

      // Self-link blocked
      const selfLink = await request(app)
        .patch(`/api/v1/lost-found/${lostId}/status`)
        .set('Authorization', `Bearer ${owner.token}`)
        .send({ status: 'REUNITED', reunitedWithReportId: lostId });
      expect(selfLink.status).toBe(400);

      // Human reporter confirms REUNITED linked to FOUND report -> syncs BOTH reports & BOTH animals atomically
      const reunite = await request(app)
        .patch(`/api/v1/lost-found/${lostId}/status`)
        .set('Authorization', `Bearer ${owner.token}`)
        .send({ status: 'REUNITED', reunitedWithReportId: foundId });
      expect(reunite.status).toBe(200);
      expect(reunite.body.report.status).toBe('REUNITED');
      expect(reunite.body.report.reunitedWithReportId).toBe(foundId);

      // Counterpart report is also REUNITED and cross-linked
      const foundAfter = await request(app).get(`/api/v1/lost-found/${foundId}`);
      expect(foundAfter.status).toBe(200);
      expect(foundAfter.body.report.status).toBe('REUNITED');
      expect(foundAfter.body.report.reunitedWithReportId).toBe(lostId);

      // Both linked animals are REUNITED in DB
      const animalRows = await pool.query(
        'SELECT id, status FROM animals WHERE id = ANY($1::uuid[])',
        [[lostAnimalId, foundAnimalId]]
      );
      expect(animalRows.rows.every((r) => r.status === 'REUNITED')).toBe(true);

      // Excluded from Discover, status filter on Discover, Nearby, Duplicate candidates & Recommendations
      const discoverRes = await request(app).get('/api/v1/animals?limit=50');
      expect(discoverRes.status).toBe(200);
      expect(discoverRes.body.items.some((a) => a.id === lostAnimalId || a.id === foundAnimalId)).toBe(false);

      const discoverReunitedFilter = await request(app).get('/api/v1/animals?status=REUNITED&limit=50');
      expect(discoverReunitedFilter.status).toBe(200);
      expect(discoverReunitedFilter.body.items).toHaveLength(0);

      const nearbyRes = await request(app).get(
        '/api/v1/animals/nearby?latitude=26.9124&longitude=75.7873&radius=25000&limit=50'
      );
      expect(nearbyRes.status).toBe(200);
      expect(nearbyRes.body.items.some((a) => a.id === lostAnimalId || a.id === foundAnimalId)).toBe(false);

      const embRepo = createEmbeddingRepository();
      const dupCandidates = await embRepo.findNearbyAnimalCandidates({
        species: 'DOG',
        latitude: 26.9124,
        longitude: 75.7873,
        radiusMeters: 25000,
      });
      expect(dupCandidates.some((c) => c.id === lostAnimalId || c.id === foundAnimalId)).toBe(false);

      const prefRepo = createPreferenceRepository();
      const recCandidates = await prefRepo.findAdoptionCandidates({
        userLatitude: 26.9124,
        userLongitude: 75.7873,
        excludeUserId: stranger.user.id,
        limit: 80,
      });
      expect(recCandidates.some((c) => c.id === lostAnimalId || c.id === foundAnimalId)).toBe(false);

      // Still visible to owner in Dashboard listings & on /animals/:id detail page (but hidden from public user listings)
      const ownerListings = await request(app)
        .get(`/api/v1/users/${owner.user.id}/listings`)
        .set('Authorization', `Bearer ${owner.token}`);
      expect(ownerListings.status).toBe(200);
      const ownerCoco = ownerListings.body.items.find((a) => a.id === lostAnimalId);
      expect(ownerCoco).toBeDefined();
      expect(ownerCoco.status).toBe('REUNITED');

      const publicUserListings = await request(app).get(`/api/v1/users/${owner.user.id}/listings`);
      expect(publicUserListings.status).toBe(200);
      expect(publicUserListings.body.items.some((a) => a.id === lostAnimalId)).toBe(false);

      const detailRes = await request(app)
        .get(`/api/v1/animals/${lostAnimalId}`)
        .set('Authorization', `Bearer ${owner.token}`);
      expect(detailRes.status).toBe(200);
      expect(detailRes.body.animal.status).toBe('REUNITED');

      // Terminal REUNITED cannot transition again
      const postReunite = await request(app)
        .patch(`/api/v1/lost-found/${lostId}/status`)
        .set('Authorization', `Bearer ${owner.token}`)
        .send({ status: 'ACTIVE' });
      expect(postReunite.status).toBe(409);
    } finally {
      for (const aId of createdAnimalIds) {
        await pool.query('DELETE FROM animals WHERE id = $1', [aId]).catch(() => {});
      }
      for (const uId of createdUserIds) {
        await pool.query('DELETE FROM users WHERE id = $1', [uId]).catch(() => {});
      }
    }
  });

  it('syncs animal status updates (REUNITED, ARCHIVED, admin REMOVED) back to lost_found_reports and enforces transition rules', async () => {
    const app = createApp({ authRateLimiter: (_req, _res, next) => next() });
    const createdUserIds = [];
    const createdAnimalIds = [];

    const createTestUser = async (name, role = 'USER') => {
      const email = `p5c-rev-${crypto.randomUUID().slice(0, 8)}@example.com`;
      const res = await pool.query(
        `INSERT INTO users (full_name, email, password_hash, role, city, is_email_verified)
         VALUES ($1, $2, 'hash', $3, 'Jaipur', TRUE)
         RETURNING id, full_name, email, role, account_status, token_version`,
        [name, email, role]
      );
      const user = res.rows[0];
      createdUserIds.push(user.id);
      return { user, token: signAccessToken(user).token };
    };

    try {
      const owner = await createTestUser('Owner User', 'USER');
      const admin = await createTestUser('Admin User', 'ADMIN');

      // 1. Reverse REUNITED via PATCH /animals/:id/status syncs lost_found_reports -> REUNITED
      const repA = await request(app)
        .post('/api/v1/lost-found')
        .set('Authorization', `Bearer ${owner.token}`)
        .send({
          reportType: 'LOST',
          name: 'Milo',
          species: 'CAT',
          color: 'Tabby',
          eventTimestamp: '2026-12-08T10:30:00Z',
          latitude: 26.9124,
          longitude: 75.7873,
          areaLabel: 'Bapu Nagar, Jaipur',
          distinguishingFeatures: 'Orange tabby cat with white paws.',
        });
      expect(repA.status).toBe(201);
      createdAnimalIds.push(repA.body.report.animalId);

      const markAnimalReunited = await request(app)
        .patch(`/api/v1/animals/${repA.body.report.animalId}/status`)
        .set('Authorization', `Bearer ${owner.token}`)
        .send({ status: 'REUNITED' });
      expect(markAnimalReunited.status).toBe(200);
      expect(markAnimalReunited.body.animal.status).toBe('REUNITED');

      const lfAfterA = await request(app).get(`/api/v1/lost-found/${repA.body.report.id}`);
      expect(lfAfterA.status).toBe(200);
      expect(lfAfterA.body.report.status).toBe('REUNITED');

      // Terminal animal REUNITED cannot revert to AVAILABLE
      const revertAnimal = await request(app)
        .patch(`/api/v1/animals/${repA.body.report.animalId}/status`)
        .set('Authorization', `Bearer ${owner.token}`)
        .send({ status: 'AVAILABLE' });
      expect(revertAnimal.status).toBe(409);

      // 2. Owner archive (DELETE /animals/:id -> ARCHIVED) closes linked active report
      const repB = await request(app)
        .post('/api/v1/lost-found')
        .set('Authorization', `Bearer ${owner.token}`)
        .send({
          reportType: 'LOST',
          name: 'Sheru',
          species: 'DOG',
          color: 'Black',
          eventTimestamp: '2026-12-08T11:30:00Z',
          latitude: 26.9124,
          longitude: 75.7873,
          areaLabel: 'Tonk Road, Jaipur',
          distinguishingFeatures: 'Black indie dog wearing blue collar.',
        });
      expect(repB.status).toBe(201);
      createdAnimalIds.push(repB.body.report.animalId);

      const archiveRes = await request(app)
        .delete(`/api/v1/animals/${repB.body.report.animalId}`)
        .set('Authorization', `Bearer ${owner.token}`);
      expect(archiveRes.status).toBe(200);
      expect(archiveRes.body.animal.status).toBe('ARCHIVED');

      const lfAfterB = await request(app).get(`/api/v1/lost-found/${repB.body.report.id}`);
      expect(lfAfterB.status).toBe(200);
      expect(lfAfterB.body.report.status).toBe('CLOSED');

      // 3. Admin remove listing (DELETE /admin/listings/:id -> REMOVED) closes linked active report
      const repC = await request(app)
        .post('/api/v1/lost-found')
        .set('Authorization', `Bearer ${owner.token}`)
        .send({
          reportType: 'FOUND',
          species: 'DOG',
          color: 'Brown',
          eventTimestamp: '2026-12-08T12:30:00Z',
          latitude: 26.9124,
          longitude: 75.7873,
          areaLabel: 'Malviya Nagar, Jaipur',
          distinguishingFeatures: 'Found brown pup near park gate.',
        });
      expect(repC.status).toBe(201);
      createdAnimalIds.push(repC.body.report.animalId);

      const adminRemoveRes = await request(app)
        .delete(`/api/v1/admin/listings/${repC.body.report.animalId}`)
        .set('Authorization', `Bearer ${admin.token}`)
        .send({ reason: 'Spam test listing removal' });
      expect(adminRemoveRes.status).toBe(200);
      expect(adminRemoveRes.body.listing.status).toBe('REMOVED');

      const lfAfterC = await request(app).get(`/api/v1/lost-found/${repC.body.report.id}`);
      expect(lfAfterC.status).toBe(200);
      expect(lfAfterC.body.report.status).toBe('CLOSED');

      // 4. Adoption listing cannot be marked REUNITED
      const adoptionAnimal = await request(app)
        .post('/api/v1/animals')
        .set('Authorization', `Bearer ${owner.token}`)
        .send({
          species: 'DOG',
          description: 'Adoptable community dog looking for a loving home.',
          latitude: 26.9124,
          longitude: 75.7873,
          areaLabel: 'Jaipur',
          listingType: 'ADOPTION',
        });
      expect(adoptionAnimal.status).toBe(201);
      createdAnimalIds.push(adoptionAnimal.body.animal.id);

      const badReunite = await request(app)
        .patch(`/api/v1/animals/${adoptionAnimal.body.animal.id}/status`)
        .set('Authorization', `Bearer ${owner.token}`)
        .send({ status: 'REUNITED' });
      expect(badReunite.status).toBe(400);
    } finally {
      for (const aId of createdAnimalIds) {
        await pool.query('DELETE FROM animals WHERE id = $1', [aId]).catch(() => {});
      }
      for (const uId of createdUserIds) {
        await pool.query('DELETE FROM users WHERE id = $1', [uId]).catch(() => {});
      }
    }
  });
});
