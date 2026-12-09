import crypto from 'node:crypto';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { pool } from '../src/config/db.js';
import { signAccessToken } from '../src/utils/jwt.js';

const TINY_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+X2ZkAAAAASUVORK5CYII=',
  'base64'
);

describe('Phase 5d Animal Medical Records (Real PostgreSQL + MinIO)', () => {
  it('enforces owner/caregiver/org-staff permissions and locks VET_VERIFIED records against ordinary user edits', async () => {
    const app = createApp({ authRateLimiter: (_req, _res, next) => next() });
    const createdUserIds = [];
    const createdAnimalIds = [];
    const createdOrgIds = [];

    const createTestUser = async (name, role = 'USER') => {
      const email = `p5d-${crypto.randomUUID().slice(0, 8)}@example.com`;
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
      const owner = await createTestUser('Listing Owner');
      const caregiver = await createTestUser('Active Foster');
      const stranger = await createTestUser('Random User');
      const orgStaff = await createTestUser('Verified Shelter Staff', 'ORGANIZATION');

      // Seed a VERIFIED organization and active STAFF membership
      const orgRes = await pool.query(
        `INSERT INTO organizations (name, contact_email, city, verification_status, created_by)
         VALUES ('Jaipur Shelter Clinic', 'clinic@example.com', 'Jaipur', 'VERIFIED', $1)
         RETURNING id`,
        [orgStaff.user.id]
      );
      const orgId = orgRes.rows[0].id;
      createdOrgIds.push(orgId);

      await pool.query(
        `INSERT INTO organization_members (organization_id, user_id, member_role, status, joined_at)
         VALUES ($1, $2, 'STAFF', 'ACTIVE', NOW())`,
        [orgId, orgStaff.user.id]
      );

      // Owner creates animal
      const animalRes = await request(app)
        .post('/api/v1/animals')
        .set('Authorization', `Bearer ${owner.token}`)
        .send({
          name: 'Simba',
          species: 'DOG',
          description: 'Recovering young pup receiving vaccination series.',
          latitude: 26.9124,
          longitude: 75.7873,
          areaLabel: 'C-Scheme, Jaipur',
          listingType: 'ADOPTION',
        });
      expect(animalRes.status).toBe(201);
      const animalId = animalRes.body.animal.id;
      createdAnimalIds.push(animalId);

      // Grant caregiver an APPROVED foster placement on this animal
      await pool.query(
        `INSERT INTO foster_requests (animal_id, foster_user_id, requester_id, start_date, status)
         VALUES ($1, $2, $3, '2026-12-08', 'ACTIVE')`,
        [animalId, caregiver.user.id, owner.user.id]
      );

      // 1. Stranger blocked (403)
      const strangerAdd = await request(app)
        .post(`/api/v1/animals/${animalId}/medical-records`)
        .set('Authorization', `Bearer ${stranger.token}`)
        .send({
          recordType: 'VACCINATION',
          title: 'Unauthorized entry',
          description: 'Should fail ownership check',
          treatmentDate: '2026-12-08',
        });
      expect(strangerAdd.status).toBe(403);

      // 2. Owner tries to spoof markVetVerified -> forced to USER_ENTERED
      const ownerAdd = await request(app)
        .post(`/api/v1/animals/${animalId}/medical-records`)
        .set('Authorization', `Bearer ${owner.token}`)
        .send({
          recordType: 'DEWORMING',
          title: 'First deworming dose',
          description: 'Oral tablet given after meal.',
          medicationInfo: 'Drontal Plus 1 tab',
          treatmentDate: '2026-12-05',
          markVetVerified: true,
        });
      expect(ownerAdd.status).toBe(201);
      expect(ownerAdd.body.record.verificationStatus).toBe('USER_ENTERED');
      const userRecId = ownerAdd.body.record.id;

      // Owner can upload supporting document photo to MinIO & edit their USER_ENTERED record
      const docRes = await request(app)
        .post(`/api/v1/medical-records/${userRecId}/document`)
        .set('Authorization', `Bearer ${owner.token}`)
        .attach('document', TINY_PNG, { filename: 'rx.png', contentType: 'image/png' });
      expect(docRes.status).toBe(200);
      expect(docRes.body.record.documentUrl).toContain('medical-docs');

      const ownerEditUserRec = await request(app)
        .put(`/api/v1/medical-records/${userRecId}`)
        .set('Authorization', `Bearer ${owner.token}`)
        .send({ description: 'Updated oral tablet dosage details.' });
      expect(ownerEditUserRec.status).toBe(200);

      // 3. Active foster caregiver CAN add a record (forced USER_ENTERED)
      const fosterAdd = await request(app)
        .post(`/api/v1/animals/${animalId}/medical-records`)
        .set('Authorization', `Bearer ${caregiver.token}`)
        .send({
          recordType: 'MEDICATION',
          title: 'Ear drops started',
          description: 'Applied prescribed ear drops twice daily.',
          treatmentDate: '2026-12-07',
        });
      expect(fosterAdd.status).toBe(201);
      expect(fosterAdd.body.record.verificationStatus).toBe('USER_ENTERED');

      // 4. Verified org staff promotes userRecId to VET_VERIFIED
      const ownerVerifyAttempt = await request(app)
        .patch(`/api/v1/medical-records/${userRecId}/verify`)
        .set('Authorization', `Bearer ${owner.token}`)
        .send({});
      expect(ownerVerifyAttempt.status).toBe(403);

      const staffVerify = await request(app)
        .patch(`/api/v1/medical-records/${userRecId}/verify`)
        .set('Authorization', `Bearer ${orgStaff.token}`)
        .send({ vetClinicName: 'Jaipur Pet Care Clinic', vetName: 'Dr. Mehta' });
      expect(staffVerify.status).toBe(200);
      expect(staffVerify.body.record.verificationStatus).toBe('VET_VERIFIED');
      expect(staffVerify.body.record.organizationId).toBe(orgId);

      // 5. Ordinary users (even original author / listing owner) CANNOT edit VET_VERIFIED records (403)
      const ownerEditVerified = await request(app)
        .put(`/api/v1/medical-records/${userRecId}`)
        .set('Authorization', `Bearer ${owner.token}`)
        .send({ title: 'Tampered verified title' });
      expect(ownerEditVerified.status).toBe(403);

      // Verifying org staff CAN edit
      const staffEditVerified = await request(app)
        .put(`/api/v1/medical-records/${userRecId}`)
        .set('Authorization', `Bearer ${orgStaff.token}`)
        .send({ title: 'Verified deworming & checkup' });
      expect(staffEditVerified.status).toBe(200);
      expect(staffEditVerified.body.record.title).toBe('Verified deworming & checkup');

      // 6. Public read shows both VET_VERIFIED and USER_ENTERED clearly
      const pubList = await request(app).get(`/api/v1/animals/${animalId}/medical-records`);
      expect(pubList.status).toBe(200);
      expect(pubList.body.items).toHaveLength(2);
      expect(pubList.body.items.some((r) => r.verificationStatus === 'VET_VERIFIED')).toBe(true);
      expect(pubList.body.items.some((r) => r.verificationStatus === 'USER_ENTERED')).toBe(true);
    } finally {
      for (const aId of createdAnimalIds) {
        await pool.query('DELETE FROM animals WHERE id = $1', [aId]).catch(() => {});
      }
      for (const oId of createdOrgIds) {
        await pool.query('DELETE FROM organizations WHERE id = $1', [oId]).catch(() => {});
      }
      for (const uId of createdUserIds) {
        await pool.query('DELETE FROM users WHERE id = $1', [uId]).catch(() => {});
      }
    }
  });
});
