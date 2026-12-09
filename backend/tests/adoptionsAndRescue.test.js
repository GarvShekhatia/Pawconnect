import crypto from 'node:crypto';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { pool } from '../src/config/db.js';
import { signAccessToken } from '../src/utils/jwt.js';

function makeApplicationPayload(animalId) {
  return {
    animalId,
    reason: 'We have a calm home and want to give this dog a loving forever family.',
    petExperience: 'Previously cared for an Indie dog for 8 years.',
    housingType: 'House with fenced yard',
    hasPetPermission: true,
    primaryCaregiver: 'Self and spouse',
    hasOtherPets: false,
    otherPetsDetails: null,
    dailyTimeCommitment: '3-4 hours daily',
    financiallyPrepared: true,
    willingVetCare: true,
  };
}

describe('Phase 3 Adoptions, Concurrency, Basic Rescue, and Notifications (Real PostgreSQL)', () => {
  it('enforces one active application per user per animal, rejects invalid/post-rejection transitions, and handles concurrent confirmations', async () => {
    const app = createApp({ authRateLimiter: (_req, _res, next) => next() });
    const createdUserIds = [];
    const createdAnimalIds = [];

    const createTestUser = async (name) => {
      const email = `p3-${crypto.randomUUID().slice(0, 8)}@example.com`;
      const res = await pool.query(
        `INSERT INTO users (full_name, email, password_hash, role, is_email_verified)
         VALUES ($1, $2, 'hash', 'USER', TRUE)
         RETURNING id, full_name, email, role, account_status, token_version`,
        [name, email]
      );
      const user = res.rows[0];
      createdUserIds.push(user.id);
      const { token } = signAccessToken(user);
      return { user, token };
    };

    try {
      const owner = await createTestUser('Listing Owner');
      const applicantA = await createTestUser('Applicant A');
      const applicantB = await createTestUser('Applicant B');

      const animalRes = await request(app)
        .post('/api/v1/animals')
        .set('Authorization', `Bearer ${owner.token}`)
        .send({
          name: 'Milo',
          species: 'DOG',
          description: 'Playful 1-year-old dog ready for adoption in Jaipur.',
          latitude: 26.9124,
          longitude: 75.7873,
          areaLabel: 'C-Scheme, Jaipur',
          listingType: 'ADOPTION',
        });
      expect(animalRes.status).toBe(201);
      const animalId = animalRes.body.animal.id;
      createdAnimalIds.push(animalId);

      // 1. Duplicate active application blocked by DB constraint
      const appA1 = await request(app)
        .post('/api/v1/adoptions')
        .set('Authorization', `Bearer ${applicantA.token}`)
        .send(makeApplicationPayload(animalId));
      expect(appA1.status).toBe(201);
      const appAId = appA1.body.application.id;

      const appADup = await request(app)
        .post('/api/v1/adoptions')
        .set('Authorization', `Bearer ${applicantA.token}`)
        .send(makeApplicationPayload(animalId));
      expect(appADup.status).toBe(409);

      // 2. Owner cannot apply to own animal
      const ownApply = await request(app)
        .post('/api/v1/adoptions')
        .set('Authorization', `Bearer ${owner.token}`)
        .send(makeApplicationPayload(animalId));
      expect(ownApply.status).toBe(400);

      // 3. Invalid transitions & authorization checks
      const applicantSelfAccept = await request(app)
        .patch(`/api/v1/adoptions/${appAId}/status`)
        .set('Authorization', `Bearer ${applicantA.token}`)
        .send({ status: 'ACCEPTED' });
      expect(applicantSelfAccept.status).toBe(403);

      const jumpToCompleted = await request(app)
        .patch(`/api/v1/adoptions/${appAId}/status`)
        .set('Authorization', `Bearer ${owner.token}`)
        .send({ status: 'COMPLETED' });
      expect(jumpToCompleted.status).toBe(409);

      // Reject appA -> terminal; never leads to ACCEPTED or COMPLETED; allows re-applying
      const rejectA = await request(app)
        .patch(`/api/v1/adoptions/${appAId}/status`)
        .set('Authorization', `Bearer ${owner.token}`)
        .send({ status: 'REJECTED', reviewerNotes: 'Need yard fence first' });
      expect(rejectA.status).toBe(200);

      const postRejectAccept = await request(app)
        .patch(`/api/v1/adoptions/${appAId}/status`)
        .set('Authorization', `Bearer ${owner.token}`)
        .send({ status: 'ACCEPTED' });
      expect(postRejectAccept.status).toBe(409);

      const postRejectComplete = await request(app)
        .patch(`/api/v1/adoptions/${appAId}/status`)
        .set('Authorization', `Bearer ${owner.token}`)
        .send({ status: 'COMPLETED' });
      expect(postRejectComplete.status).toBe(409);

      // Re-apply by Applicant A after REJECTED -> succeeds!
      const appA2 = await request(app)
        .post('/api/v1/adoptions')
        .set('Authorization', `Bearer ${applicantA.token}`)
        .send(makeApplicationPayload(animalId));
      expect(appA2.status).toBe(201);
      const appA2Id = appA2.body.application.id;

      // Applicant B applies as well
      const appB = await request(app)
        .post('/api/v1/adoptions')
        .set('Authorization', `Bearer ${applicantB.token}`)
        .send(makeApplicationPayload(animalId));
      expect(appB.status).toBe(201);
      const appBId = appB.body.application.id;

      // Owner moves both to ACCEPTED
      const acceptA = await request(app)
        .patch(`/api/v1/adoptions/${appA2Id}/status`)
        .set('Authorization', `Bearer ${owner.token}`)
        .send({ status: 'ACCEPTED' });
      expect(acceptA.status).toBe(200);

      const acceptB = await request(app)
        .patch(`/api/v1/adoptions/${appBId}/status`)
        .set('Authorization', `Bearer ${owner.token}`)
        .send({ status: 'ACCEPTED' });
      expect(acceptB.status).toBe(200);

      // 4. Simultaneous adoption confirmation race test
      const [c1, c2] = await Promise.all([
        request(app)
          .patch(`/api/v1/adoptions/${appA2Id}/status`)
          .set('Authorization', `Bearer ${owner.token}`)
          .send({ status: 'COMPLETED' }),
        request(app)
          .patch(`/api/v1/adoptions/${appBId}/status`)
          .set('Authorization', `Bearer ${owner.token}`)
          .send({ status: 'COMPLETED' }),
      ]);

      const statuses = [c1.status, c2.status].sort();
      expect(statuses).toEqual([200, 409]);

      const animalAfter = await request(app).get(`/api/v1/animals/${animalId}`);
      expect(animalAfter.body.animal.status).toBe('ADOPTED');

      // Owner received notifications & can mark them read
      const notifRes = await request(app)
        .get('/api/v1/notifications')
        .set('Authorization', `Bearer ${owner.token}`);
      expect(notifRes.status).toBe(200);
      expect(notifRes.body.unreadCount).toBeGreaterThanOrEqual(1);

      const markAll = await request(app)
        .patch('/api/v1/notifications/read-all')
        .set('Authorization', `Bearer ${owner.token}`);
      expect(markAll.status).toBe(200);
    } finally {
      for (const aId of createdAnimalIds) {
        await pool.query('DELETE FROM animals WHERE id = $1', [aId]).catch(() => {});
      }
      for (const uId of createdUserIds) {
        await pool.query('DELETE FROM users WHERE id = $1', [uId]).catch(() => {});
      }
    }
  });

  it('creates basic rescue requests, protects exact location, and enforces ownership on status updates', async () => {
    const app = createApp({ authRateLimiter: (_req, _res, next) => next() });
    const createdUserIds = [];
    const createdAnimalIds = [];

    const createTestUser = async (name) => {
      const email = `p3r-${crypto.randomUUID().slice(0, 8)}@example.com`;
      const res = await pool.query(
        `INSERT INTO users (full_name, email, password_hash, role, is_email_verified)
         VALUES ($1, $2, 'hash', 'USER', TRUE)
         RETURNING id, full_name, email, role, account_status, token_version`,
        [name, email]
      );
      const user = res.rows[0];
      createdUserIds.push(user.id);
      return { user, token: signAccessToken(user).token };
    };

    try {
      const reporter = await createTestUser('Rescue Reporter');
      const stranger = await createTestUser('Stranger');

      const createRes = await request(app)
        .post('/api/v1/rescue')
        .set('Authorization', `Bearer ${reporter.token}`)
        .send({
          species: 'DOG',
          animalCount: 1,
          emergencyType: 'INJURY',
          description: 'Injured dog unable to walk near Malviya Nagar circle.',
          urgency: 'HIGH',
          latitude: 26.8549,
          longitude: 75.8142,
          areaLabel: 'Malviya Nagar, Jaipur',
        });

      expect(createRes.status).toBe(201);
      const rescueId = createRes.body.rescue.id;
      createdAnimalIds.push(createRes.body.rescue.animalId);
      expect(createRes.body.rescue.status).toBe('OPEN');
      expect(createRes.body.rescue.exactLocation).toBeDefined();

      // Public list hides exactLocation
      const publicList = await request(app).get('/api/v1/rescue');
      expect(publicList.status).toBe(200);
      const foundInList = publicList.body.items.find((r) => r.id === rescueId);
      expect(foundInList).toBeDefined();
      expect(foundInList.exactLocation).toBeUndefined();

      // Stranger detail hides exactLocation and cannot update status
      const strangerDetail = await request(app)
        .get(`/api/v1/rescue/${rescueId}`)
        .set('Authorization', `Bearer ${stranger.token}`);
      expect(strangerDetail.status).toBe(200);
      expect(strangerDetail.body.rescue.exactLocation).toBeUndefined();

      const strangerUpdate = await request(app)
        .patch(`/api/v1/rescue/${rescueId}/status`)
        .set('Authorization', `Bearer ${stranger.token}`)
        .send({ status: 'CANCELLED' });
      expect(strangerUpdate.status).toBe(403);

      const reporterClose = await request(app)
        .patch(`/api/v1/rescue/${rescueId}/status`)
        .set('Authorization', `Bearer ${reporter.token}`)
        .send({ status: 'RESCUED', completionNotes: 'Taken to local vet clinic.' });
      expect(reporterClose.status).toBe(200);
      expect(reporterClose.body.rescue.status).toBe('RESCUED');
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
