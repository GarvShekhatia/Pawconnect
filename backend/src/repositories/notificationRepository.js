import { query } from '../config/db.js';

export function createNotificationRepository(db = { query }) {
  return {
    async create(
      { userId, title, message, notificationType, relatedEntityType = null, relatedEntityId = null },
      client = db
    ) {
      const res = await client.query(
        `INSERT INTO notifications (
           user_id, title, message, notification_type, related_entity_type, related_entity_id
         )
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING id, user_id, title, message, notification_type, related_entity_type, related_entity_id, is_read, created_at`,
        [userId, title, message, notificationType, relatedEntityType, relatedEntityId]
      );
      return res.rows[0];
    },

    async findByUser(userId, { page = 1, limit = 20, unreadOnly = false } = {}) {
      const safeLimit = Math.min(Math.max(Number(limit), 1), 50);
      const safePage = Math.max(Number(page), 1);
      const offset = (safePage - 1) * safeLimit;

      const filterClause = unreadOnly ? 'AND is_read = FALSE' : '';

      const [unreadRes, countRes, rowsRes] = await Promise.all([
        db.query(
          `SELECT COUNT(*)::int AS unread_count FROM notifications WHERE user_id = $1 AND is_read = FALSE`,
          [userId]
        ),
        db.query(
          `SELECT COUNT(*)::int AS total FROM notifications WHERE user_id = $1 ${filterClause}`,
          [userId]
        ),
        db.query(
          `SELECT id, user_id, title, message, notification_type, related_entity_type, related_entity_id, is_read, created_at
           FROM notifications
           WHERE user_id = $1 ${filterClause}
           ORDER BY created_at DESC
           LIMIT $2 OFFSET $3`,
          [userId, safeLimit, offset]
        ),
      ]);

      const total = countRes.rows[0]?.total || 0;
      return {
        items: rowsRes.rows,
        unreadCount: unreadRes.rows[0]?.unread_count || 0,
        pagination: {
          page: safePage,
          limit: safeLimit,
          total,
          totalPages: Math.max(1, Math.ceil(total / safeLimit)),
        },
      };
    },

    async markRead(id, userId) {
      const res = await db.query(
        `UPDATE notifications
         SET is_read = TRUE
         WHERE id = $1 AND user_id = $2
         RETURNING id, user_id, title, message, notification_type, related_entity_type, related_entity_id, is_read, created_at`,
        [id, userId]
      );
      return res.rows[0] || null;
    },

    async markAllRead(userId) {
      const res = await db.query(
        `UPDATE notifications SET is_read = TRUE WHERE user_id = $1 AND is_read = FALSE`,
        [userId]
      );
      return { updatedCount: res.rowCount || 0 };
    },

    async markRelatedRead({ userId, relatedEntityType, relatedEntityId }) {
      const res = await db.query(
        `UPDATE notifications
         SET is_read = TRUE
         WHERE user_id = $1
           AND related_entity_type = $2
           AND related_entity_id = $3
           AND is_read = FALSE
         RETURNING id`,
        [userId, relatedEntityType, relatedEntityId]
      );
      const countRes = await db.query(
        `SELECT COUNT(*)::int AS unread_count FROM notifications WHERE user_id = $1 AND is_read = FALSE`,
        [userId]
      );
      return {
        markedIds: res.rows.map((r) => r.id),
        unreadCount: countRes.rows[0]?.unread_count || 0,
      };
    },
  };
}

export const defaultNotificationRepository = createNotificationRepository();
