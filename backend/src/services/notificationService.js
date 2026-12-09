import { AppError } from '../middleware/errorHandler.js';
import { emitToUser } from '../realtime/realtimeHub.js';
import { defaultNotificationRepository } from '../repositories/notificationRepository.js';

export function createNotificationService(notificationRepo = defaultNotificationRepository) {
  return {
    async notifyUser(payload, client) {
      const created = await notificationRepo.create(payload, client);
      if (created && !client) {
        emitToUser(payload.userId, 'notification:new', {
          id: created.id,
          title: created.title,
          message: created.message,
          notificationType: created.notification_type,
          relatedEntityType: created.related_entity_type,
          relatedEntityId: created.related_entity_id,
          isRead: created.is_read,
          createdAt: created.created_at,
        });
      }
      return created;
    },

    async listForUser(userId, query) {
      const res = await notificationRepo.findByUser(userId, query);
      return {
        items: res.items.map((n) => ({
          id: n.id,
          title: n.title,
          message: n.message,
          notificationType: n.notification_type,
          relatedEntityType: n.related_entity_type,
          relatedEntityId: n.related_entity_id,
          isRead: n.is_read,
          createdAt: n.created_at,
        })),
        unreadCount: res.unreadCount,
        pagination: res.pagination,
      };
    },

    async markAsRead(id, userId) {
      const updated = await notificationRepo.markRead(id, userId);
      if (!updated) {
        throw new AppError(404, 'Notification not found');
      }
      return {
        id: updated.id,
        isRead: updated.is_read,
      };
    },

    async markAllAsRead(userId) {
      const result = await notificationRepo.markAllRead(userId);
      emitToUser(userId, 'notification:sync', { unreadCount: 0, markAll: true });
      return result;
    },

    async markRelatedAsRead({ userId, relatedEntityType, relatedEntityId }) {
      const result = await notificationRepo.markRelatedRead({
        userId,
        relatedEntityType,
        relatedEntityId,
      });
      if (result.markedIds.length > 0) {
        emitToUser(userId, 'notification:sync', {
          unreadCount: result.unreadCount,
          markedIds: result.markedIds,
          relatedEntityType,
          relatedEntityId,
        });
      }
      return result;
    },
  };
}

export const defaultNotificationService = createNotificationService();
