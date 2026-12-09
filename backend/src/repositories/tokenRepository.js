import { query } from '../config/db.js';

export function createTokenRepository(db = { query }) {
  return {
    async createEmailVerificationToken({ userId, tokenHash, expiresAt }) {
      await db.query(
        `INSERT INTO email_verification_tokens (user_id, token_hash, expires_at)
         VALUES ($1, $2, $3)`,
        [userId, tokenHash, expiresAt]
      );
    },

    async findValidEmailVerificationToken(tokenHash, client = db) {
      const res = await client.query(
        `SELECT id, user_id, expires_at, consumed_at
         FROM email_verification_tokens
         WHERE token_hash = $1
           AND consumed_at IS NULL
           AND expires_at > NOW()`,
        [tokenHash]
      );
      return res.rows[0] || null;
    },

    async consumeEmailVerificationToken(id, client = db) {
      await client.query(
        `UPDATE email_verification_tokens SET consumed_at = NOW() WHERE id = $1`,
        [id]
      );
    },

    async createRefreshToken({ userId, tokenHash, expiresAt }) {
      await db.query(
        `INSERT INTO refresh_tokens (user_id, token_hash, expires_at)
         VALUES ($1, $2, $3)`,
        [userId, tokenHash, expiresAt]
      );
    },

    async findValidRefreshToken(tokenHash) {
      const res = await db.query(
        `SELECT id, user_id, expires_at, revoked_at
         FROM refresh_tokens
         WHERE token_hash = $1
           AND revoked_at IS NULL
           AND expires_at > NOW()`,
        [tokenHash]
      );
      return res.rows[0] || null;
    },

    async revokeRefreshTokenByHash(tokenHash) {
      await db.query(
        `UPDATE refresh_tokens SET revoked_at = NOW() WHERE token_hash = $1 AND revoked_at IS NULL`,
        [tokenHash]
      );
    },

    async revokeAllUserRefreshTokens(userId) {
      await db.query(
        `UPDATE refresh_tokens SET revoked_at = NOW() WHERE user_id = $1 AND revoked_at IS NULL`,
        [userId]
      );
    },

    async revokeAccessToken({ jti, userId, expiresAt }) {
      await db.query(
        `INSERT INTO revoked_tokens (jti, user_id, expires_at)
         VALUES ($1, $2, $3)
         ON CONFLICT (jti) DO NOTHING`,
        [jti, userId, expiresAt]
      );
    },

    async isAccessTokenRevoked(jti) {
      const res = await db.query(
        `SELECT 1 FROM revoked_tokens WHERE jti = $1 LIMIT 1`,
        [jti]
      );
      return res.rowCount > 0;
    },
  };
}

export const defaultTokenRepository = createTokenRepository();
