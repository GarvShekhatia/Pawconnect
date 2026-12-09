import { query, withTransaction } from '../config/db.js';
import { AppError } from '../middleware/errorHandler.js';

const APP_SELECT = `
  aa.id, aa.animal_id, aa.applicant_id,
  aa.reason, aa.pet_experience, aa.housing_type, aa.has_pet_permission,
  aa.primary_caregiver, aa.has_other_pets, aa.other_pets_details,
  aa.daily_time_commitment, aa.financially_prepared, aa.willing_vet_care,
  aa.status, aa.reviewer_notes, aa.reviewed_by, aa.reviewed_at, aa.completed_at,
  aa.version, aa.created_at, aa.updated_at,
  a.name AS animal_name, a.species AS animal_species, a.breed AS animal_breed,
  a.listing_type AS animal_listing_type, a.status AS animal_status,
  a.created_by AS animal_owner_id, a.area_label AS animal_area_label,
  applicant.full_name AS applicant_name, applicant.city AS applicant_city,
  applicant.verification_status AS applicant_verification_status,
  owner.full_name AS owner_name
`;

export function createAdoptionRepository(db = { query, withTransaction }) {
  return {
    async create(data) {
      try {
        const res = await db.query(
          `INSERT INTO adoption_applications (
             animal_id, applicant_id, reason, pet_experience, housing_type,
             has_pet_permission, primary_caregiver, has_other_pets, other_pets_details,
             daily_time_commitment, financially_prepared, willing_vet_care
           )
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
           RETURNING id`,
          [
            data.animalId,
            data.applicantId,
            data.reason,
            data.petExperience,
            data.housingType,
            data.hasPetPermission,
            data.primaryCaregiver,
            data.hasOtherPets,
            data.otherPetsDetails || null,
            data.dailyTimeCommitment,
            data.financiallyPrepared,
            data.willingVetCare,
          ]
        );
        return this.findById(res.rows[0].id);
      } catch (err) {
        if (err.code === '23505') {
          throw new AppError(
            409,
            'You already have an active adoption application for this animal'
          );
        }
        throw err;
      }
    },

    async findById(id) {
      const res = await db.query(
        `SELECT ${APP_SELECT}
         FROM adoption_applications aa
         JOIN animals a ON a.id = aa.animal_id
         JOIN users applicant ON applicant.id = aa.applicant_id
         JOIN users owner ON owner.id = a.created_by
         WHERE aa.id = $1`,
        [id]
      );
      return res.rows[0] || null;
    },

    async findByApplicant(applicantId, { page = 1, limit = 20 } = {}) {
      const safeLimit = Math.min(Math.max(Number(limit), 1), 50);
      const safePage = Math.max(Number(page), 1);
      const offset = (safePage - 1) * safeLimit;

      const countRes = await db.query(
        `SELECT COUNT(*)::int AS total FROM adoption_applications WHERE applicant_id = $1`,
        [applicantId]
      );
      const total = countRes.rows[0]?.total || 0;

      const rowsRes = await db.query(
        `SELECT ${APP_SELECT}
         FROM adoption_applications aa
         JOIN animals a ON a.id = aa.animal_id
         JOIN users applicant ON applicant.id = aa.applicant_id
         JOIN users owner ON owner.id = a.created_by
         WHERE aa.applicant_id = $1
         ORDER BY aa.created_at DESC
         LIMIT $2 OFFSET $3`,
        [applicantId, safeLimit, offset]
      );

      return {
        items: rowsRes.rows,
        pagination: {
          page: safePage,
          limit: safeLimit,
          total,
          totalPages: Math.max(1, Math.ceil(total / safeLimit)),
        },
      };
    },

    async findReceivedByOwner(ownerId, { status, page = 1, limit = 20 } = {}) {
      const params = [ownerId];
      let statusClause = '';
      if (status) {
        params.push(status);
        statusClause = `AND aa.status = $${params.length}`;
      }

      const safeLimit = Math.min(Math.max(Number(limit), 1), 50);
      const safePage = Math.max(Number(page), 1);
      const offset = (safePage - 1) * safeLimit;

      const countRes = await db.query(
        `SELECT COUNT(*)::int AS total
         FROM adoption_applications aa
         JOIN animals a ON a.id = aa.animal_id
         WHERE a.created_by = $1 ${statusClause}`,
        params
      );
      const total = countRes.rows[0]?.total || 0;

      const rowsRes = await db.query(
        `SELECT ${APP_SELECT}
         FROM adoption_applications aa
         JOIN animals a ON a.id = aa.animal_id
         JOIN users applicant ON applicant.id = aa.applicant_id
         JOIN users owner ON owner.id = a.created_by
         WHERE a.created_by = $1 ${statusClause}
         ORDER BY aa.created_at DESC
         LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, safeLimit, offset]
      );

      return {
        items: rowsRes.rows,
        pagination: {
          page: safePage,
          limit: safeLimit,
          total,
          totalPages: Math.max(1, Math.ceil(total / safeLimit)),
        },
      };
    },

    async updateStatus({ id, expectedVersion, nextStatus, reviewerNotes, reviewedBy }) {
      const res = await db.query(
        `UPDATE adoption_applications
         SET status = $2,
             reviewer_notes = COALESCE($3, reviewer_notes),
             reviewed_by = COALESCE($4, reviewed_by),
             reviewed_at = CASE WHEN $4 IS NOT NULL THEN NOW() ELSE reviewed_at END,
             version = version + 1,
             updated_at = NOW()
         WHERE id = $1 AND version = $5
         RETURNING id`,
        [id, nextStatus, reviewerNotes ?? null, reviewedBy ?? null, expectedVersion]
      );
      if (res.rowCount === 0) {
        throw new AppError(409, 'Application was modified concurrently; please retry');
      }
      return this.findById(id);
    },

    async confirmAdoptionTransactional({ applicationId, reviewerId, isAdmin, reviewerNotes }) {
      return db.withTransaction(async (client) => {
        // Lock the parent animal row first so concurrent confirmations serialize cleanly without deadlocking.
        const animalRes = await client.query(
          `SELECT a.id, a.name, a.species, a.created_by, a.status, a.version
           FROM adoption_applications aa
           JOIN animals a ON a.id = aa.animal_id
           WHERE aa.id = $1
           FOR UPDATE OF a`,
          [applicationId]
        );
        const animal = animalRes.rows[0];
        if (!animal) {
          throw new AppError(404, 'Adoption application not found');
        }

        const appRes = await client.query(
          `SELECT id, animal_id, applicant_id, status, version
           FROM adoption_applications
           WHERE id = $1
           FOR UPDATE`,
          [applicationId]
        );
        const app = appRes.rows[0];
        if (!app) {
          throw new AppError(404, 'Adoption application not found');
        }

        if (animal.created_by !== reviewerId && !isAdmin) {
          throw new AppError(403, 'Only the listing owner can confirm this adoption');
        }

        if (animal.status === 'ADOPTED') {
          throw new AppError(409, 'This animal has already been adopted');
        }

        if (animal.status !== 'AVAILABLE') {
          throw new AppError(409, `Animal is currently ${animal.status} and cannot be adopted`);
        }

        if (app.status !== 'ACCEPTED') {
          throw new AppError(
            409,
            `Application in status ${app.status} cannot be confirmed (must be ACCEPTED first)`
          );
        }

        try {
          await client.query(
            `UPDATE adoption_applications
             SET status = 'COMPLETED',
                 reviewer_notes = COALESCE($2, reviewer_notes),
                 reviewed_by = $3,
                 reviewed_at = COALESCE(reviewed_at, NOW()),
                 completed_at = NOW(),
                 version = version + 1,
                 updated_at = NOW()
             WHERE id = $1 AND version = $4`,
            [applicationId, reviewerNotes ?? null, reviewerId, app.version]
          );
        } catch (err) {
          if (err.code === '23505') {
            throw new AppError(409, 'This animal already has a completed adoption');
          }
          throw err;
        }

        await client.query(
          `UPDATE animals
           SET status = 'ADOPTED',
               version = version + 1,
               updated_at = NOW()
           WHERE id = $1 AND version = $2`,
          [animal.id, animal.version]
        );

        const competingRes = await client.query(
          `UPDATE adoption_applications
           SET status = 'REJECTED',
               reviewer_notes = COALESCE(reviewer_notes, 'Animal was adopted by another applicant'),
               reviewed_by = $3,
               reviewed_at = NOW(),
               version = version + 1,
               updated_at = NOW()
           WHERE animal_id = $1
             AND id <> $2
             AND status IN ('PENDING', 'UNDER_REVIEW', 'SHORTLISTED', 'ACCEPTED')
           RETURNING applicant_id`,
          [animal.id, applicationId, reviewerId]
        );

        const fullApp = await client.query(
          `SELECT ${APP_SELECT}
           FROM adoption_applications aa
           JOIN animals a ON a.id = aa.animal_id
           JOIN users applicant ON applicant.id = aa.applicant_id
           JOIN users owner ON owner.id = a.created_by
           WHERE aa.id = $1`,
          [applicationId]
        );

        return {
          application: fullApp.rows[0],
          animalName: animal.name || animal.species,
          competingApplicantIds: competingRes.rows.map((r) => r.applicant_id),
        };
      });
    },
  };
}

export const defaultAdoptionRepository = createAdoptionRepository();
