import { query } from '../config/db.js';

const USER_COLUMNS = `
  id, full_name, email, password_hash, phone, profile_image_url, city,
  role, verification_status, is_email_verified, email_verified_at,
  is_phone_verified, account_status, suspended_reason, suspended_at,
  token_version, created_at, updated_at
`;

export function createUserRepository(db = { query }) {
  return {
    async findByEmail(email) {
      const normalized = email.trim().toLowerCase();
      const res = await db.query(
        `SELECT ${USER_COLUMNS} FROM users WHERE email = $1`,
        [normalized]
      );
      return res.rows[0] || null;
    },

    async findById(id) {
      const res = await db.query(
        `SELECT ${USER_COLUMNS} FROM users WHERE id = $1`,
        [id]
      );
      return res.rows[0] || null;
    },

    async create({ fullName, email, passwordHash, city, phone, role, verificationStatus }) {
      const res = await db.query(
        `INSERT INTO users (full_name, email, password_hash, city, phone, role, verification_status)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         RETURNING ${USER_COLUMNS}`,
        [fullName, email.trim().toLowerCase(), passwordHash, city || null, phone || null, role, verificationStatus]
      );
      return res.rows[0];
    },

    async updateProfile(id, { fullName, city, phone }) {
      const res = await db.query(
        `UPDATE users
         SET full_name = COALESCE($2, full_name),
             city = COALESCE($3, city),
             phone = COALESCE($4, phone),
             updated_at = NOW()
         WHERE id = $1
         RETURNING ${USER_COLUMNS}`,
        [id, fullName ?? null, city ?? null, phone ?? null]
      );
      return res.rows[0] || null;
    },

    async updateProfileImage(id, imageUrl) {
      const res = await db.query(
        `UPDATE users
         SET profile_image_url = $2,
             updated_at = NOW()
         WHERE id = $1
         RETURNING ${USER_COLUMNS}`,
        [id, imageUrl]
      );
      return res.rows[0] || null;
    },

    async markEmailVerified(userId, client = db) {
      const res = await client.query(
        `UPDATE users
         SET is_email_verified = TRUE,
             email_verified_at = COALESCE(email_verified_at, NOW()),
             updated_at = NOW()
         WHERE id = $1
         RETURNING ${USER_COLUMNS}`,
        [userId]
      );
      return res.rows[0] || null;
    },
  };
}

export const defaultUserRepository = createUserRepository();
