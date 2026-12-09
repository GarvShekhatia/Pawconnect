import bcrypt from 'bcrypt';
import { query } from './db.js';
import { env } from './env.js';

export async function ensureFirstAdmin({
  db = { query },
  adminConfig = env.admin,
} = {}) {
  if (!adminConfig?.email || !adminConfig?.password) {
    return { created: false, reason: 'ADMIN_EMAIL or ADMIN_PASSWORD not configured' };
  }

  const existingAdmin = await db.query(
    `SELECT id FROM users WHERE role = 'ADMIN' LIMIT 1`
  );
  if (existingAdmin.rowCount > 0) {
    return { created: false, reason: 'Admin already exists' };
  }

  const normalizedEmail = adminConfig.email.trim().toLowerCase();
  const passwordHash = await bcrypt.hash(adminConfig.password, 12);

  const existingByEmail = await db.query(
    `SELECT id FROM users WHERE email = $1`,
    [normalizedEmail]
  );

  if (existingByEmail.rowCount > 0) {
    await db.query(
      `UPDATE users
       SET role = 'ADMIN',
           verification_status = 'VERIFIED',
           is_email_verified = TRUE,
           email_verified_at = COALESCE(email_verified_at, NOW()),
           account_status = 'ACTIVE',
           updated_at = NOW()
       WHERE id = $1`,
      [existingByEmail.rows[0].id]
    );
    return { created: true, promoted: true, email: normalizedEmail };
  }

  await db.query(
    `INSERT INTO users (
       full_name, email, password_hash, role, verification_status,
       is_email_verified, email_verified_at, account_status
     )
     VALUES ($1, $2, $3, 'ADMIN', 'VERIFIED', TRUE, NOW(), 'ACTIVE')`,
    [adminConfig.fullName || 'PawConnect Admin', normalizedEmail, passwordHash]
  );

  return { created: true, promoted: false, email: normalizedEmail };
}
