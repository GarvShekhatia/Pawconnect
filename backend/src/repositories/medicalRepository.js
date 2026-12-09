import { query, withTransaction } from '../config/db.js';

export function createMedicalRepository(db = { query, withTransaction }) {
  return {
    async checkAnimalCaregiverAccess(animalId, userId) {
      const [fosterRes, rescueRes, orgRes] = await Promise.all([
        db.query(
          `SELECT 1 FROM foster_requests
           WHERE animal_id = $1 AND foster_user_id = $2 AND status IN ('APPROVED', 'ACTIVE')
           LIMIT 1`,
          [animalId, userId]
        ),
        db.query(
          `SELECT 1 FROM rescue_requests
           WHERE animal_id = $1 AND assigned_volunteer_id = $2
             AND status IN ('ACCEPTED', 'IN_PROGRESS', 'RESCUED')
           LIMIT 1`,
          [animalId, userId]
        ),
        db.query(
          `SELECT o.id AS organization_id
           FROM organization_members om
           JOIN organizations o ON o.id = om.organization_id
           WHERE om.user_id = $1
             AND om.status = 'ACTIVE'
             AND om.member_role IN ('OWNER', 'ADMIN', 'STAFF')
             AND o.verification_status = 'VERIFIED'
           LIMIT 1`,
          [userId]
        ),
      ]);

      return {
        isActiveFoster: Boolean(fosterRes.rows[0]),
        isAssignedVolunteer: Boolean(rescueRes.rows[0]),
        verifiedOrgId: orgRes.rows[0]?.organization_id || null,
      };
    },

    async getVerifiedOrgForUser(userId) {
      const res = await db.query(
        `SELECT o.id AS organization_id
         FROM organization_members om
         JOIN organizations o ON o.id = om.organization_id
         WHERE om.user_id = $1
           AND om.status = 'ACTIVE'
           AND om.member_role IN ('OWNER', 'ADMIN', 'STAFF')
           AND o.verification_status = 'VERIFIED'
         LIMIT 1`,
        [userId]
      );
      return res.rows[0]?.organization_id || null;
    },

    async isUserStaffOfOrg(userId, organizationId) {
      if (!organizationId) return false;
      const res = await db.query(
        `SELECT 1 FROM organization_members om
         JOIN organizations o ON o.id = om.organization_id
         WHERE om.organization_id = $1
           AND om.user_id = $2
           AND om.status = 'ACTIVE'
           AND om.member_role IN ('OWNER', 'ADMIN', 'STAFF')
           AND o.verification_status = 'VERIFIED'
         LIMIT 1`,
        [organizationId, userId]
      );
      return Boolean(res.rows[0]);
    },

    async create({
      animalId,
      recordType,
      title,
      description,
      medicationInfo,
      vetClinicName,
      vetName,
      documentUrl,
      treatmentDate,
      addedBy,
      organizationId,
      verificationStatus,
      verifiedBy,
      verifiedAt,
    }) {
      const res = await db.query(
        `INSERT INTO medical_records (
           animal_id, record_type, title, description, medication_info,
           vet_clinic_name, vet_name, document_url, treatment_date,
           added_by, organization_id, verification_status, verified_by, verified_at
         )
         VALUES (
           $1, $2, $3, $4, $5,
           $6, $7, $8, $9::date,
           $10, $11, $12, $13, $14::timestamptz
         )
         RETURNING id`,
        [
          animalId,
          recordType,
          title,
          description,
          medicationInfo || null,
          vetClinicName || null,
          vetName || null,
          documentUrl || null,
          treatmentDate,
          addedBy,
          organizationId || null,
          verificationStatus || 'USER_ENTERED',
          verifiedBy || null,
          verifiedAt || null,
        ]
      );
      return this.findById(res.rows[0].id);
    },

    async findById(id) {
      const res = await db.query(
        `SELECT
           mr.*,
           a.created_by AS animal_owner_id,
           au.full_name AS added_by_name,
           au.role AS added_by_role,
           vu.full_name AS verified_by_name,
           org.name AS organization_name
         FROM medical_records mr
         JOIN animals a ON a.id = mr.animal_id
         JOIN users au ON au.id = mr.added_by
         LEFT JOIN users vu ON vu.id = mr.verified_by
         LEFT JOIN organizations org ON org.id = mr.organization_id
         WHERE mr.id = $1`,
        [id]
      );
      return res.rows[0] || null;
    },

    async findByAnimalId(animalId) {
      const res = await db.query(
        `SELECT
           mr.*,
           a.created_by AS animal_owner_id,
           au.full_name AS added_by_name,
           au.role AS added_by_role,
           vu.full_name AS verified_by_name,
           org.name AS organization_name
         FROM medical_records mr
         JOIN animals a ON a.id = mr.animal_id
         JOIN users au ON au.id = mr.added_by
         LEFT JOIN users vu ON vu.id = mr.verified_by
         LEFT JOIN organizations org ON org.id = mr.organization_id
         WHERE mr.animal_id = $1
         ORDER BY mr.treatment_date DESC, mr.created_at DESC`,
        [animalId]
      );
      return res.rows;
    },

    async update(id, fields) {
      const res = await db.query(
        `UPDATE medical_records
         SET record_type = COALESCE($2, record_type),
             title = COALESCE($3, title),
             description = COALESCE($4, description),
             medication_info = COALESCE($5, medication_info),
             vet_clinic_name = COALESCE($6, vet_clinic_name),
             vet_name = COALESCE($7, vet_name),
             treatment_date = COALESCE($8::date, treatment_date),
             document_url = COALESCE($9, document_url),
             updated_at = NOW()
         WHERE id = $1
         RETURNING id`,
        [
          id,
          fields.recordType ?? null,
          fields.title ?? null,
          fields.description ?? null,
          fields.medicationInfo ?? null,
          fields.vetClinicName ?? null,
          fields.vetName ?? null,
          fields.treatmentDate ?? null,
          fields.documentUrl ?? null,
        ]
      );
      if (!res.rows[0]) return null;
      return this.findById(id);
    },

    async verifyRecord(id, { verifiedBy, organizationId, vetClinicName, vetName }) {
      const res = await db.query(
        `UPDATE medical_records
         SET verification_status = 'VET_VERIFIED',
             verified_by = $2,
             verified_at = NOW(),
             organization_id = COALESCE($3, organization_id),
             vet_clinic_name = COALESCE($4, vet_clinic_name),
             vet_name = COALESCE($5, vet_name),
             updated_at = NOW()
         WHERE id = $1
         RETURNING id`,
        [id, verifiedBy, organizationId || null, vetClinicName || null, vetName || null]
      );
      if (!res.rows[0]) return null;
      return this.findById(id);
    },
  };
}

export const defaultMedicalRepository = createMedicalRepository();
