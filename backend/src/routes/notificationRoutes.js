import { Router } from 'express';
import { createNotificationController } from '../controllers/notificationController.js';
import { authenticateJwt } from '../middleware/auth.js';

export function createNotificationRouter({
  notificationService,
  authMiddleware = authenticateJwt,
} = {}) {
  const router = Router();
  const controller = createNotificationController(notificationService);

  router.use(authMiddleware);

  router.get('/', controller.list);
  router.patch('/read-all', controller.markAllRead);
  router.patch('/:id/read', controller.markRead);

  return router;
}
