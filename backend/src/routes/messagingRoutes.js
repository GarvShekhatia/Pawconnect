import { Router } from 'express';
import { z } from 'zod';
import { createMessagingController } from '../controllers/messagingController.js';
import { authenticateJwt } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';

const startConversationSchema = z.object({
  recipientId: z.string().uuid('Valid recipientId is required'),
  animalId: z.string().uuid().nullable().optional(),
});

const sendMessageSchema = z
  .object({
    content: z.string().trim().max(2000).optional(),
    attachmentUrl: z.string().url().optional(),
    messageType: z.enum(['TEXT', 'IMAGE']).default('TEXT'),
  })
  .refine((v) => Boolean(v.content?.trim() || v.attachmentUrl), {
    message: 'Message content or attachmentUrl is required',
  });

const blockSchema = z
  .object({
    reason: z.string().trim().max(500).optional(),
  })
  .optional();

const reportUserSchema = z.object({
  reason: z.string().trim().min(3).max(80),
  description: z.string().trim().max(1000).optional(),
  messageId: z.string().uuid().optional(),
});

export function createConversationRouter({
  messagingService,
  authMiddleware = authenticateJwt,
} = {}) {
  const router = Router();
  const controller = createMessagingController(messagingService);

  router.use(authMiddleware);

  router.post('/', validateBody(startConversationSchema), controller.startConversation);
  router.get('/', controller.listConversations);
  router.get('/:id/messages', controller.listMessages);
  router.post('/:id/messages', validateBody(sendMessageSchema), controller.sendMessage);
  router.patch('/:id/read', controller.markRead);

  return router;
}

export function createUserSafetyRouter({
  messagingService,
  authMiddleware = authenticateJwt,
} = {}) {
  const router = Router();
  const controller = createMessagingController(messagingService);

  router.get('/me/blocked', authMiddleware, controller.listBlocked);
  router.post('/:id/block', authMiddleware, validateBody(blockSchema), controller.blockUser);
  router.delete('/:id/block', authMiddleware, controller.unblockUser);
  router.post('/:id/report', authMiddleware, validateBody(reportUserSchema), controller.reportUser);

  return router;
}
