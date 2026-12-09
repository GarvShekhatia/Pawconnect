import { AppError } from '../middleware/errorHandler.js';
import { defaultNotificationService } from '../services/notificationService.js';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function createNotificationController(notificationService = defaultNotificationService) {
  return {
    async list(req, res, next) {
      try {
        const result = await notificationService.listForUser(req.user.id, {
          unreadOnly: req.query.unreadOnly === 'true',
          page: req.query.page ? Number(req.query.page) : 1,
          limit: req.query.limit ? Number(req.query.limit) : 20,
        });
        return res.status(200).json(result);
      } catch (err) {
        return next(err);
      }
    },

    async markRead(req, res, next) {
      try {
        if (!UUID_REGEX.test(req.params.id)) {
          throw new AppError(400, 'Invalid notification ID format');
        }
        const notification = await notificationService.markAsRead(req.params.id, req.user.id);
        return res.status(200).json({ notification });
      } catch (err) {
        return next(err);
      }
    },

    async markAllRead(req, res, next) {
      try {
        const result = await notificationService.markAllAsRead(req.user.id);
        return res.status(200).json(result);
      } catch (err) {
        return next(err);
      }
    },
  };
}
