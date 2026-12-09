import { query, withTransaction } from '../config/db.js';

export function buildPairKey(userA, userB) {
  return [userA, userB].sort().join(':');
}

export function createMessagingRepository(db = { query, withTransaction }) {
  return {
    async isBlockedEitherWay(userA, userB) {
      const res = await db.query(
        `SELECT 1 FROM blocked_users
         WHERE (blocker_id = $1 AND blocked_id = $2)
            OR (blocker_id = $2 AND blocked_id = $1)
         LIMIT 1`,
        [userA, userB]
      );
      return Boolean(res.rows[0]);
    },

    async getOrCreateConversation({ userA, userB, animalId = null }) {
      const pairKey = buildPairKey(userA, userB);
      return db.withTransaction(async (client) => {
        const convRes = await client.query(
          `INSERT INTO conversations (pair_key, animal_id)
           VALUES ($1, $2)
           ON CONFLICT (pair_key) DO UPDATE SET
             animal_id = COALESCE(conversations.animal_id, EXCLUDED.animal_id),
             updated_at = NOW()
           RETURNING id`,
          [pairKey, animalId || null]
        );
        const convId = convRes.rows[0].id;

        await client.query(
          `INSERT INTO conversation_participants (conversation_id, user_id)
           VALUES ($1, $2), ($1, $3)
           ON CONFLICT (conversation_id, user_id) DO NOTHING`,
          [convId, userA, userB]
        );

        return this.findConversationByIdForUser(convId, userA, client);
      });
    },

    async getConversationParticipants(conversationId, conn = db) {
      const res = await conn.query(
        `SELECT user_id FROM conversation_participants WHERE conversation_id = $1`,
        [conversationId]
      );
      return res.rows.map((r) => r.user_id);
    },

    async findConversationByIdForUser(conversationId, currentUserId, conn = db) {
      const res = await conn.query(
        `SELECT
           c.id, c.pair_key, c.animal_id, c.created_at, c.updated_at,
           a.name AS animal_name, a.species AS animal_species,
           other.id AS peer_id, other.full_name AS peer_name,
           other.city AS peer_city, other.verification_status AS peer_verification_status,
           (
             SELECT COUNT(*)::int FROM messages m
             WHERE m.conversation_id = c.id AND m.sender_id <> $2 AND m.read_at IS NULL
           ) AS unread_count,
           lm.content AS last_message_content,
           lm.message_type AS last_message_type,
           lm.created_at AS last_message_at
         FROM conversations c
         JOIN conversation_participants cp_self
           ON cp_self.conversation_id = c.id AND cp_self.user_id = $2
         JOIN conversation_participants cp_other
           ON cp_other.conversation_id = c.id AND cp_other.user_id <> $2
         JOIN users other ON other.id = cp_other.user_id
         LEFT JOIN animals a ON a.id = c.animal_id
         LEFT JOIN LATERAL (
           SELECT content, message_type, created_at
           FROM messages
           WHERE conversation_id = c.id
           ORDER BY created_at DESC, id DESC
           LIMIT 1
         ) lm ON TRUE
         WHERE c.id = $1`,
        [conversationId, currentUserId]
      );
      return res.rows[0] || null;
    },

    async listConversationsForUser(userId) {
      const res = await db.query(
        `SELECT
           c.id, c.pair_key, c.animal_id, c.created_at, c.updated_at,
           a.name AS animal_name, a.species AS animal_species,
           other.id AS peer_id, other.full_name AS peer_name,
           other.city AS peer_city, other.verification_status AS peer_verification_status,
           (
             SELECT COUNT(*)::int FROM messages m
             WHERE m.conversation_id = c.id AND m.sender_id <> $1 AND m.read_at IS NULL
           ) AS unread_count,
           lm.content AS last_message_content,
           lm.message_type AS last_message_type,
           lm.created_at AS last_message_at
         FROM conversations c
         JOIN conversation_participants cp_self
           ON cp_self.conversation_id = c.id AND cp_self.user_id = $1
         JOIN conversation_participants cp_other
           ON cp_other.conversation_id = c.id AND cp_other.user_id <> $1
         JOIN users other ON other.id = cp_other.user_id
         LEFT JOIN animals a ON a.id = c.animal_id
         LEFT JOIN LATERAL (
           SELECT content, message_type, created_at
           FROM messages
           WHERE conversation_id = c.id
           ORDER BY created_at DESC, id DESC
           LIMIT 1
         ) lm ON TRUE
         ORDER BY COALESCE(lm.created_at, c.updated_at) DESC, c.id DESC`,
        [userId]
      );
      return res.rows;
    },

    async getMessagesAndMarkRead(conversationId, readerId, { page = 1, limit = 50 } = {}) {
      const safeLimit = Math.min(Math.max(Number(limit), 1), 100);
      const safePage = Math.max(Number(page), 1);
      const offset = (safePage - 1) * safeLimit;

      await db.query(
        `UPDATE messages
         SET read_at = NOW()
         WHERE conversation_id = $1 AND sender_id <> $2 AND read_at IS NULL`,
        [conversationId, readerId]
      );

      const countRes = await db.query(
        `SELECT COUNT(*)::int AS total FROM messages WHERE conversation_id = $1`,
        [conversationId]
      );
      const total = countRes.rows[0]?.total || 0;

      const rowsRes = await db.query(
        `SELECT m.id, m.conversation_id, m.sender_id, m.content, m.attachment_url,
                m.message_type, m.read_at, m.created_at,
                u.full_name AS sender_name
         FROM messages m
         JOIN users u ON u.id = m.sender_id
         WHERE m.conversation_id = $1
         ORDER BY m.created_at ASC
         LIMIT $2 OFFSET $3`,
        [conversationId, safeLimit, offset]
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

    async createMessage({ conversationId, senderId, content, attachmentUrl, messageType }) {
      return db.withTransaction(async (client) => {
        const res = await client.query(
          `INSERT INTO messages (conversation_id, sender_id, content, attachment_url, message_type)
           VALUES ($1, $2, $3, $4, $5)
           RETURNING id`,
          [conversationId, senderId, content || null, attachmentUrl || null, messageType || 'TEXT']
        );
        await client.query(`UPDATE conversations SET updated_at = NOW() WHERE id = $1`, [
          conversationId,
        ]);

        const fullRes = await client.query(
          `SELECT m.id, m.conversation_id, m.sender_id, m.content, m.attachment_url,
                  m.message_type, m.read_at, m.created_at,
                  u.full_name AS sender_name
           FROM messages m
           JOIN users u ON u.id = m.sender_id
           WHERE m.id = $1`,
          [res.rows[0].id]
        );
        return fullRes.rows[0];
      });
    },

    async markConversationRead(conversationId, readerId) {
      const res = await db.query(
        `UPDATE messages
         SET read_at = NOW()
         WHERE conversation_id = $1 AND sender_id <> $2 AND read_at IS NULL`,
        [conversationId, readerId]
      );
      return { markedCount: res.rowCount };
    },

    async blockUser({ blockerId, blockedId, reason }) {
      await db.query(
        `INSERT INTO blocked_users (blocker_id, blocked_id, reason)
         VALUES ($1, $2, $3)
         ON CONFLICT (blocker_id, blocked_id) DO UPDATE SET reason = COALESCE(EXCLUDED.reason, blocked_users.reason)`,
        [blockerId, blockedId, reason || null]
      );
      return { blockedId, blocked: true };
    },

    async unblockUser({ blockerId, blockedId }) {
      await db.query(`DELETE FROM blocked_users WHERE blocker_id = $1 AND blocked_id = $2`, [
        blockerId,
        blockedId,
      ]);
      return { blockedId, blocked: false };
    },

    async listBlockedUsers(blockerId) {
      const res = await db.query(
        `SELECT bu.id, bu.blocked_id, bu.reason, bu.created_at, u.full_name, u.city
         FROM blocked_users bu
         JOIN users u ON u.id = bu.blocked_id
         WHERE bu.blocker_id = $1
         ORDER BY bu.created_at DESC`,
        [blockerId]
      );
      return res.rows;
    },

    async createUserOrMessageReport({ reporterId, targetType, reportedUserId, messageId, reason, description }) {
      const res = await db.query(
        `INSERT INTO reports (reporter_id, target_type, reported_user_id, message_id, reason, description, status)
         VALUES ($1, $2, $3, $4, $5, $6, 'OPEN')
         RETURNING id, target_type, reported_user_id, message_id, reason, status, created_at`,
        [reporterId, targetType, reportedUserId, messageId || null, reason, description || null]
      );
      return res.rows[0];
    },
  };
}

export const defaultMessagingRepository = createMessagingRepository();
