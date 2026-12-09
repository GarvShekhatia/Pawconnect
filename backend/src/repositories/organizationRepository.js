import { query, withTransaction } from '../config/db.js';

export function createOrganizationRepository(db = { query, withTransaction }) {
  return {
    async create({
      name,
      description,
      contactEmail,
      phone,
      website,
      registrationNumber,
      verificationDocUrl,
      city,
      areaLabel,
      latitude,
      longitude,
      createdBy,
    }) {
      const hasCoords =
        typeof latitude === 'number' &&
        Number.isFinite(latitude) &&
        typeof longitude === 'number' &&
        Number.isFinite(longitude);

      return db.withTransaction(async (client) => {
        const orgRes = await client.query(
          `INSERT INTO organizations (
             name, description, contact_email, phone, website, registration_number,
             verification_doc_url, city, area_label, location, verification_status, created_by
           )
           VALUES (
             $1, $2, $3, $4, $5, $6, $7, $8, $9,
             CASE WHEN $10::double precision IS NOT NULL AND $11::double precision IS NOT NULL
               THEN ST_SetSRID(ST_MakePoint($11, $10), 4326)::geography ELSE NULL END,
             'PENDING', $12
           )
           RETURNING id`,
          [
            name,
            description || null,
            contactEmail,
            phone || null,
            website || null,
            registrationNumber || null,
            verificationDocUrl || null,
            city,
            areaLabel || null,
            hasCoords ? latitude : null,
            hasCoords ? longitude : null,
            createdBy,
          ]
        );
        const orgId = orgRes.rows[0].id;

        await client.query(
          `INSERT INTO organization_members (organization_id, user_id, member_role, status, joined_at)
           VALUES ($1, $2, 'OWNER', 'ACTIVE', NOW())`,
          [orgId, createdBy]
        );

        return this.findById(orgId, client);
      });
    },

    async findById(id, conn = db) {
      const res = await conn.query(
        `SELECT o.id, o.name, o.description, o.contact_email, o.phone, o.website,
                o.registration_number, o.verification_doc_url, o.city, o.area_label,
                o.verification_status, o.verified_by, o.verified_at, o.created_by,
                o.created_at, o.updated_at,
                u.full_name AS owner_name
         FROM organizations o
         JOIN users u ON u.id = o.created_by
         WHERE o.id = $1`,
        [id]
      );
      return res.rows[0] || null;
    },

    async findMany({ city, verificationStatus, page = 1, limit = 20 } = {}) {
      const params = [];
      const clauses = [];
      if (city) {
        params.push(`%${city}%`);
        clauses.push(`o.city ILIKE $${params.length}`);
      }
      if (verificationStatus) {
        params.push(verificationStatus);
        clauses.push(`o.verification_status = $${params.length}`);
      }
      const whereSql = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
      const safeLimit = Math.min(Math.max(Number(limit), 1), 50);
      const safePage = Math.max(Number(page), 1);
      const offset = (safePage - 1) * safeLimit;

      const countRes = await db.query(
        `SELECT COUNT(*)::int AS total FROM organizations o ${whereSql}`,
        params
      );
      const total = countRes.rows[0]?.total || 0;

      const rowsRes = await db.query(
        `SELECT o.id, o.name, o.description, o.contact_email, o.phone, o.website,
                o.registration_number, o.city, o.area_label,
                o.verification_status, o.verified_at, o.created_by, o.created_at, o.updated_at
         FROM organizations o
         ${whereSql}
         ORDER BY CASE o.verification_status WHEN 'VERIFIED' THEN 1 WHEN 'PENDING' THEN 2 ELSE 3 END ASC, o.created_at DESC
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

    async getMemberRole(organizationId, userId) {
      const res = await db.query(
        `SELECT member_role, status
         FROM organization_members
         WHERE organization_id = $1 AND user_id = $2`,
        [organizationId, userId]
      );
      return res.rows[0] || null;
    },

    async update(id, fields) {
      const res = await db.query(
        `UPDATE organizations
         SET name = COALESCE($2, name),
             description = COALESCE($3, description),
             website = COALESCE($4, website),
             area_label = COALESCE($5, area_label),
             verification_doc_url = COALESCE($6, verification_doc_url),
             updated_at = NOW()
         WHERE id = $1
         RETURNING id`,
        [
          id,
          fields.name ?? null,
          fields.description ?? null,
          fields.website ?? null,
          fields.areaLabel ?? null,
          fields.verificationDocUrl ?? null,
        ]
      );
      if (!res.rows[0]) return null;
      return this.findById(id);
    },

    async listMembers(organizationId) {
      const res = await db.query(
        `SELECT om.id, om.organization_id, om.user_id, om.member_role, om.status,
                om.joined_at, om.created_at, u.full_name, u.city, u.verification_status
         FROM organization_members om
         JOIN users u ON u.id = om.user_id
         WHERE om.organization_id = $1 AND om.status <> 'REMOVED'
         ORDER BY om.created_at ASC`,
        [organizationId]
      );
      return res.rows;
    },

    async upsertMember({ organizationId, userId, memberRole, invitedBy }) {
      await db.query(
        `INSERT INTO organization_members (organization_id, user_id, member_role, status, invited_by, joined_at)
         VALUES ($1, $2, $3, 'ACTIVE', $4, NOW())
         ON CONFLICT (organization_id, user_id) DO UPDATE SET
           member_role = EXCLUDED.member_role,
           status = 'ACTIVE',
           joined_at = COALESCE(organization_members.joined_at, NOW())`,
        [organizationId, userId, memberRole, invitedBy]
      );
      return this.listMembers(organizationId);
    },

    async updateMember({ organizationId, userId, memberRole, status }) {
      const res = await db.query(
        `UPDATE organization_members
         SET member_role = COALESCE($3, member_role),
             status = COALESCE($4, status)
         WHERE organization_id = $1 AND user_id = $2
         RETURNING id`,
        [organizationId, userId, memberRole ?? null, status ?? null]
      );
      if (!res.rows[0]) return null;
      return this.listMembers(organizationId);
    },

    async verifyWithAudit({ id, verificationStatus, note, actorId, ipAddress }) {
      return db.withTransaction(async (client) => {
        const res = await client.query(
          `UPDATE organizations
           SET verification_status = $2::varchar,
               verified_by = $3,
               verified_at = NOW(),
               updated_at = NOW()
           WHERE id = $1
           RETURNING id, name, created_by, verification_status, verified_at`,
          [id, verificationStatus, actorId]
        );
        const org = res.rows[0];
        if (!org) return null;

        await client.query(
          `INSERT INTO audit_logs (actor_id, action, target_type, target_id, details, ip_address)
           VALUES ($1, $2, 'ORGANIZATION', $3, $4::jsonb, $5)`,
          [
            actorId,
            verificationStatus === 'VERIFIED' ? 'ORG_VERIFY' : 'ORG_UPDATE',
            id,
            JSON.stringify({ verificationStatus, note: note || null }),
            ipAddress || null,
          ]
        );

        return org;
      });
    },
  };
}

export const defaultOrganizationRepository = createOrganizationRepository();
