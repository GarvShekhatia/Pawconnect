import crypto from 'node:crypto';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { pool } from '../src/config/db.js';
import { signAccessToken } from '../src/utils/jwt.js';

describe('Phase 5b Foster Management (Real PostgreSQL)', () => {
  it('enforces foster location privacy, bidirectional requests, approval ownership, capacity, and lifecycle transitions', async () => {
    const app = createApp({ authRateLimiter: (_req, _res, next) => next() });
    const createdUserIds = [];
    const createdAnimalIds = [];

    const createTestUser = async (name) => {
      const email = `p5b-${crypto.randomUUID().slice(0, 8)}@example.com`;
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
      const owner = await createTestUser('Foster Animal Owner');
      const caregiver = await createTestUser('Foster Caregiver');
      const rival = await createTestUser('Rival Caregiver');
      const stranger = await createTestUser('Stranger');

      // 1. Caregiver creates profile -> exactLocation visible to self, stripped on /available
      const profRes = await request(app)
        .post('/api/v1/foster/profile')
        .set('Authorization', `Bearer ${caregiver.token}`)
        .send({
          preferredSpecies: 'BOTH',
          availableFrom: '2026-12-01',
          availableUntil: '2027-02-28',
          availableSpace: 'Spare quiet bedroom and balcony',
          capacity: 1,
          latitude: 26.9124,
          longitude: 75.7873,
          areaLabel: 'C-Scheme, Jaipur',
          experience: 'Fostered 4 kittens previously',
        });
      expect(profRes.status).toBe(200);
      expect(profRes.body.profile.exactLocation).toBeDefined();

      await request(app)
        .post('/api/v1/foster/profile')
        .set('Authorization', `Bearer ${rival.token}`)
        .send({
          preferredSpecies: 'DOG',
          availableFrom: '2026-12-01',
          availableSpace: 'Ground floor veranda',
          capacity: 2,
          latitude: 26.86,
          longitude: 75.81,
          areaLabel: 'Malviya Nagar, Jaipur',
        });

      const availCats = await request(app)
        .get('/api/v1/foster/available?species=CAT&availableOn=2026-12-15')
        .set('Authorization', `Bearer ${owner.token}`);
      expect(availCats.status).toBe(200);
      const matchCaregiver = availCats.body.items.find((p) => p.userId === caregiver.user.id);
      expect(matchCaregiver).toBeDefined();
      expect(matchCaregiver.exactLocation).toBeUndefined();
      // Rival only wants DOG, so filtered out of CAT search
      expect(availCats.body.items.some((p) => p.userId === rival.user.id)).toBe(false);

      // 2. Owner creates a FOSTER listing
      const animalRes = await request(app)
        .post('/api/v1/animals')
        .set('Authorization', `Bearer ${owner.token}`)
        .send({
          name: 'Biscuit',
          species: 'CAT',
          description: 'Recovering kitten needing a calm 3-week foster home.',
          latitude: 26.915,
          longitude: 75.79,
          areaLabel: 'C-Scheme, Jaipur',
          listingType: 'FOSTER',
        });
      expect(animalRes.status).toBe(201);
      const animalId = animalRes.body.animal.id;
      createdAnimalIds.push(animalId);

      // 3. Caregiver offers to foster -> duplicate blocked -> caregiver cannot self-approve
      const offerRes = await request(app)
        .post('/api/v1/foster/requests')
        .set('Authorization', `Bearer ${caregiver.token}`)
        .send({
          animalId,
          startDate: '2026-12-10',
          endDate: '2026-12-31',
          notes: 'Ready to pick up tomorrow.',
        });
      expect(offerRes.status).toBe(201);
      const reqId = offerRes.body.request.id;

      const dupOffer = await request(app)
        .post('/api/v1/foster/requests')
        .set('Authorization', `Bearer ${caregiver.token}`)
        .send({ animalId, startDate: '2026-12-10' });
      expect(dupOffer.status).toBe(409);

      const selfApprove = await request(app)
        .patch(`/api/v1/foster/requests/${reqId}/status`)
        .set('Authorization', `Bearer ${caregiver.token}`)
        .send({ status: 'APPROVED' });
      expect(selfApprove.status).toBe(403);

      const strangerUpdate = await request(app)
        .patch(`/api/v1/foster/requests/${reqId}/status`)
        .set('Authorization', `Bearer ${stranger.token}`)
        .send({ status: 'CANCELLED' });
      expect(strangerUpdate.status).toBe(403);

      // Owner approves -> rival concurrent offer approved blocked by unique partial index (409)
      const approveRes = await request(app)
        .patch(`/api/v1/foster/requests/${reqId}/status`)
        .set('Authorization', `Bearer ${owner.token}`)
        .send({ status: 'APPROVED' });
      expect(approveRes.status).toBe(200);

      const rivalOffer = await request(app)
        .post('/api/v1/foster/requests')
        .set('Authorization', `Bearer ${rival.token}`)
        .send({ animalId, startDate: '2026-12-10' });
      expect(rivalOffer.status).toBe(201);

      const rivalApprove = await request(app)
        .patch(`/api/v1/foster/requests/${rivalOffer.body.request.id}/status`)
        .set('Authorization', `Bearer ${owner.token}`)
        .send({ status: 'APPROVED' });
      expect(rivalApprove.status).toBe(409);

      // 4. Mark ACTIVE -> animal becomes FOSTERED, caregiver reaches capacity 1 -> FULL
      const activeRes = await request(app)
        .patch(`/api/v1/foster/requests/${reqId}/status`)
        .set('Authorization', `Bearer ${owner.token}`)
        .send({ status: 'ACTIVE' });
      expect(activeRes.status).toBe(200);
      expect(activeRes.body.request.status).toBe('ACTIVE');

      const animalMid = await request(app).get(`/api/v1/animals/${animalId}`);
      expect(animalMid.body.animal.status).toBe('FOSTERED');

      const profFull = await request(app)
        .get('/api/v1/foster/profile/me')
        .set('Authorization', `Bearer ${caregiver.token}`);
      expect(profFull.body.profile.status).toBe('FULL');

      // Cannot cancel an ACTIVE foster stay
      const cancelActive = await request(app)
        .patch(`/api/v1/foster/requests/${reqId}/status`)
        .set('Authorization', `Bearer ${owner.token}`)
        .send({ status: 'CANCELLED' });
      expect(cancelActive.status).toBe(409);

      // Complete foster stay -> animal returns to AVAILABLE, caregiver returns to AVAILABLE
      const completeRes = await request(app)
        .patch(`/api/v1/foster/requests/${reqId}/status`)
        .set('Authorization', `Bearer ${caregiver.token}`)
        .send({ status: 'COMPLETED', notes: 'Recovered and ready for forever home' });
      expect(completeRes.status).toBe(200);
      expect(completeRes.body.request.status).toBe('COMPLETED');

      const animalAfter = await request(app).get(`/api/v1/animals/${animalId}`);
      expect(animalAfter.body.animal.status).toBe('AVAILABLE');

      const profRestored = await request(app)
        .get('/api/v1/foster/profile/me')
        .set('Authorization', `Bearer ${caregiver.token}`);
      expect(profRestored.body.profile.status).toBe('AVAILABLE');

      // 5. Reverse direction: Owner invites caregiver -> caregiver approves (owner cannot self-approve)
      const inviteRes = await request(app)
        .post('/api/v1/foster/requests')
        .set('Authorization', `Bearer ${owner.token}`)
        .send({
          animalId,
          fosterUserId: caregiver.user.id,
          startDate: '2027-01-05',
          notes: 'Could you foster Biscuit again during clinic renovation?',
        });
      expect(inviteRes.status).toBe(201);

      const ownerSelfApprove = await request(app)
        .patch(`/api/v1/foster/requests/${inviteRes.body.request.id}/status`)
        .set('Authorization', `Bearer ${owner.token}`)
        .send({ status: 'APPROVED' });
      expect(ownerSelfApprove.status).toBe(403);

      const caregiverApprove = await request(app)
        .patch(`/api/v1/foster/requests/${inviteRes.body.request.id}/status`)
        .set('Authorization', `Bearer ${caregiver.token}`)
        .send({ status: 'APPROVED' });
      expect(caregiverApprove.status).toBe(200);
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
