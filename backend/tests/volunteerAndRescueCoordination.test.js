import crypto from 'node:crypto';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { pool } from '../src/config/db.js';
import { signAccessToken } from '../src/utils/jwt.js';

describe('Phase 5a Volunteer Profiles, Verification & Rescue Coordination (Real PostgreSQL)', () => {
  it('enforces verification, nearby alerts, exclusive concurrent accept, location privacy, dispatch/decline, and progress', async () => {
    const app = createApp({ authRateLimiter: (_req, _res, next) => next() });
    const createdUserIds = [];
    const createdAnimalIds = [];

    const createTestUser = async (name, role = 'USER') => {
      const email = `p5a-${crypto.randomUUID().slice(0, 8)}@example.com`;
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
      const admin = await createTestUser('Phase5 Admin', 'ADMIN');
      const reporter = await createTestUser('Reporter');
      const volA = await createTestUser('Volunteer A');
      const volB = await createTestUser('Volunteer B');
      const plainUser = await createTestUser('Plain User');

      // 1. Both volunteers apply
      const applyA = await request(app)
        .post('/api/v1/volunteers/apply')
        .set('Authorization', `Bearer ${volA.token}`)
        .send({
          bio: 'Experienced street dog feeder and rescue coordinator in Jaipur.',
          experience: '3 years handling injured dogs and cats with NGO teams.',
          hasTransport: true,
          serviceRadiusKm: 15,
          latitude: 26.9124,
          longitude: 75.7873,
        });
      expect(applyA.status).toBe(200);
      expect(applyA.body.profile.verificationStatus).toBe('PENDING');

      const applyB = await request(app)
        .post('/api/v1/volunteers/apply')
        .set('Authorization', `Bearer ${volB.token}`)
        .send({
          bio: 'Cat rescuer with carrier crate and two-wheeler in Malviya Nagar.',
          experience: '2 years with community sterilization drives.',
          hasTransport: true,
          serviceRadiusKm: 20,
          latitude: 26.86,
          longitude: 75.81,
        });
      expect(applyB.status).toBe(200);

      // Unverified volunteer cannot toggle availability or query nearby rescues
      const unverifiedAvail = await request(app)
        .patch('/api/v1/volunteers/me/availability')
        .set('Authorization', `Bearer ${volA.token}`)
        .send({ isAvailable: true });
      expect(unverifiedAvail.status).toBe(403);

      const unverifiedNearby = await request(app)
        .get('/api/v1/rescue/nearby?latitude=26.91&longitude=75.78')
        .set('Authorization', `Bearer ${volA.token}`);
      expect(unverifiedNearby.status).toBe(403);

      // Non-admin cannot verify volunteers
      const nonAdminVerify = await request(app)
        .patch(`/api/v1/admin/volunteers/${volA.user.id}/verify`)
        .set('Authorization', `Bearer ${plainUser.token}`)
        .send({ verificationStatus: 'VERIFIED' });
      expect(nonAdminVerify.status).toBe(403);

      // Admin verifies both volunteers
      const verifyA = await request(app)
        .patch(`/api/v1/admin/volunteers/${volA.user.id}/verify`)
        .set('Authorization', `Bearer ${admin.token}`)
        .send({ verificationStatus: 'VERIFIED', note: 'Verified ID and references' });
      expect(verifyA.status).toBe(200);
      expect(verifyA.body.volunteer.verificationStatus).toBe('VERIFIED');

      const verifyB = await request(app)
        .patch(`/api/v1/admin/volunteers/${volB.user.id}/verify`)
        .set('Authorization', `Bearer ${admin.token}`)
        .send({ verificationStatus: 'VERIFIED' });
      expect(verifyB.status).toBe(200);

      // Volunteer A turns on availability at C-Scheme Jaipur
      const availA = await request(app)
        .patch('/api/v1/volunteers/me/availability')
        .set('Authorization', `Bearer ${volA.token}`)
        .send({ isAvailable: true, serviceRadiusKm: 15, latitude: 26.9124, longitude: 75.7873 });
      expect(availA.status).toBe(200);
      expect(availA.body.profile.isAvailable).toBe(true);

      // 2. Reporter creates a rescue within Volunteer A's radius
      const createRes = await request(app)
        .post('/api/v1/rescue')
        .set('Authorization', `Bearer ${reporter.token}`)
        .send({
          species: 'DOG',
          animalCount: 1,
          emergencyType: 'INJURY',
          description: 'Injured Indie dog near Statue Circle needing transport to shelter.',
          urgency: 'HIGH',
          latitude: 26.909,
          longitude: 75.801,
          areaLabel: 'C-Scheme, Jaipur',
        });
      expect(createRes.status).toBe(201);
      const rescue1Id = createRes.body.rescue.id;
      createdAnimalIds.push(createRes.body.rescue.animalId);

      // Volunteer A received a nearby alert notification
      const notifsA = await request(app)
        .get('/api/v1/notifications')
        .set('Authorization', `Bearer ${volA.token}`);
      expect(notifsA.status).toBe(200);
      expect(notifsA.body.items.some((n) => n.notificationType === 'RESCUE_NEARBY' && n.relatedEntityId === rescue1Id)).toBe(true);

      // Nearby endpoint returns approximate coordinates only (never exactLocation)
      const nearbyRes = await request(app)
        .get('/api/v1/rescue/nearby?latitude=26.9124&longitude=75.7873&radius=15000')
        .set('Authorization', `Bearer ${volA.token}`);
      expect(nearbyRes.status).toBe(200);
      const nearbyItem = nearbyRes.body.items.find((r) => r.id === rescue1Id);
      expect(nearbyItem).toBeDefined();
      expect(nearbyItem.exactLocation).toBeUndefined();

      // Exact location is hidden before accept
      const preAcceptDetail = await request(app)
        .get(`/api/v1/rescue/${rescue1Id}`)
        .set('Authorization', `Bearer ${volA.token}`);
      expect(preAcceptDetail.status).toBe(200);
      expect(preAcceptDetail.body.rescue.exactLocation).toBeUndefined();

      // Plain user cannot accept
      const plainAccept = await request(app)
        .post(`/api/v1/rescue/${rescue1Id}/accept`)
        .set('Authorization', `Bearer ${plainUser.token}`)
        .send({});
      expect(plainAccept.status).toBe(403);

      // 3. Exclusive concurrent accept: A vs B -> strictly one 200 and one 409 Conflict
      const [accA, accB] = await Promise.all([
        request(app).post(`/api/v1/rescue/${rescue1Id}/accept`).set('Authorization', `Bearer ${volA.token}`).send({}),
        request(app).post(`/api/v1/rescue/${rescue1Id}/accept`).set('Authorization', `Bearer ${volB.token}`).send({}),
      ]);
      const statuses = [accA.status, accB.status].sort((x, y) => x - y);
      expect(statuses).toEqual([200, 409]);

      const winner = accA.status === 200 ? volA : volB;
      const loser = accA.status === 200 ? volB : volA;

      // Exact location is revealed ONLY to the assigned volunteer, never to the non-assigned volunteer
      const winnerDetail = await request(app)
        .get(`/api/v1/rescue/${rescue1Id}`)
        .set('Authorization', `Bearer ${winner.token}`);
      expect(winnerDetail.status).toBe(200);
      expect(winnerDetail.body.rescue.exactLocation).toBeDefined();

      const loserDetail = await request(app)
        .get(`/api/v1/rescue/${rescue1Id}`)
        .set('Authorization', `Bearer ${loser.token}`);
      expect(loserDetail.status).toBe(200);
      expect(loserDetail.body.rescue.exactLocation).toBeUndefined();

      // Assigned volunteer cannot cancel (403), but can advance IN_PROGRESS -> RESCUED
      const volCancel = await request(app)
        .patch(`/api/v1/rescue/${rescue1Id}/status`)
        .set('Authorization', `Bearer ${winner.token}`)
        .send({ status: 'CANCELLED' });
      expect(volCancel.status).toBe(403);

      const inProg = await request(app)
        .patch(`/api/v1/rescue/${rescue1Id}/status`)
        .set('Authorization', `Bearer ${winner.token}`)
        .send({ status: 'IN_PROGRESS', note: 'Picked up dog from street' });
      expect(inProg.status).toBe(200);
      expect(inProg.body.rescue.status).toBe('IN_PROGRESS');

      const rescued = await request(app)
        .patch(`/api/v1/rescue/${rescue1Id}/status`)
        .set('Authorization', `Bearer ${winner.token}`)
        .send({ status: 'RESCUED', completionNotes: 'Admitted to partner shelter clinic' });
      expect(rescued.status).toBe(200);
      expect(rescued.body.rescue.status).toBe('RESCUED');

      const closed = await request(app)
        .patch(`/api/v1/rescue/${rescue1Id}/status`)
        .set('Authorization', `Bearer ${reporter.token}`)
        .send({ status: 'CLOSED', note: 'Thank you!' });
      expect(closed.status).toBe(200);
      expect(closed.body.rescue.status).toBe('CLOSED');

      // 4. Dispatch (OPEN -> ASSIGNED) and Decline (ASSIGNED -> OPEN)
      const createRes2 = await request(app)
        .post('/api/v1/rescue')
        .set('Authorization', `Bearer ${reporter.token}`)
        .send({
          species: 'CAT',
          animalCount: 1,
          emergencyType: 'TRAPPED',
          description: 'Kitten stuck in fenced courtyard near Vaishali Nagar.',
          urgency: 'MEDIUM',
          latitude: 26.912,
          longitude: 75.744,
          areaLabel: 'Vaishali Nagar, Jaipur',
        });
      expect(createRes2.status).toBe(201);
      const rescue2Id = createRes2.body.rescue.id;
      createdAnimalIds.push(createRes2.body.rescue.animalId);

      // Volunteer cannot assign themselves or someone else (403)
      const volAssign = await request(app)
        .post(`/api/v1/rescue/${rescue2Id}/assign`)
        .set('Authorization', `Bearer ${volA.token}`)
        .send({ volunteerId: volB.user.id });
      expect(volAssign.status).toBe(403);

      // Admin dispatches rescue2 to volB
      const adminAssign = await request(app)
        .post(`/api/v1/rescue/${rescue2Id}/assign`)
        .set('Authorization', `Bearer ${admin.token}`)
        .send({ volunteerId: volB.user.id, note: 'Closest verified cat rescuer' });
      expect(adminAssign.status).toBe(200);
      expect(adminAssign.body.rescue.status).toBe('ASSIGNED');
      expect(adminAssign.body.rescue.assignedVolunteerId).toBe(volB.user.id);

      // Volunteer A cannot accept a rescue explicitly ASSIGNED to Volunteer B
      const stealAttempt = await request(app)
        .post(`/api/v1/rescue/${rescue2Id}/accept`)
        .set('Authorization', `Bearer ${volA.token}`)
        .send({});
      expect(stealAttempt.status).toBe(409);

      // Volunteer B declines -> returns to OPEN queue cleanly
      const declineB = await request(app)
        .post(`/api/v1/rescue/${rescue2Id}/decline`)
        .set('Authorization', `Bearer ${volB.token}`)
        .send({ note: 'Vehicle unavailable right now' });
      expect(declineB.status).toBe(200);
      expect(declineB.body.rescue.status).toBe('OPEN');
      expect(declineB.body.rescue.assignedVolunteerId).toBeNull();
    } finally {
      for (const aId of createdAnimalIds) {
        await pool.query('DELETE FROM animals WHERE id = $1', [aId]).catch(() => {});
      }
      for (const uId of createdUserIds) {
        await pool.query('DELETE FROM audit_logs WHERE actor_id = $1', [uId]).catch(() => {});
        await pool.query('DELETE FROM users WHERE id = $1', [uId]).catch(() => {});
      }
    }
  });
});
