import { Router } from 'express';
import { z } from 'zod';
import { createRescueController } from '../controllers/rescueController.js';
import { authenticateJwt, optionalAuth } from '../middleware/auth.js';
import { createMultiImageUploadMiddleware } from '../middleware/upload.js';
import { validateBody } from '../middleware/validate.js';

const createRescueSchema = z.object({
  species: z.enum(['DOG', 'CAT', 'OTHER', 'UNKNOWN']),
  animalCount: z.number().int().min(1).max(50).default(1),
  emergencyType: z.string().trim().min(2).max(80),
  description: z.string().trim().min(10, 'Please describe the injury or condition').max(2500),
  urgency: z.enum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  areaLabel: z.string().trim().min(2).max(160),
});

const updateStatusSchema = z.object({
  status: z.enum(['IN_PROGRESS', 'RESCUED', 'CLOSED', 'CANCELLED']),
  note: z.string().trim().max(500).optional(),
  completionNotes: z.string().trim().max(1500).optional(),
});

const assignSchema = z.object({
  volunteerId: z.string().uuid('Valid volunteerId is required'),
  note: z.string().trim().max(500).optional(),
});

const respondSchema = z
  .object({
    note: z.string().trim().max(500).optional(),
  })
  .optional();

export function createRescueRouter({
  rescueService,
  authMiddleware = authenticateJwt,
  optionalAuthMiddleware = optionalAuth,
  multiUploadMiddleware = createMultiImageUploadMiddleware({
    fieldName: 'images',
    maxBytes: 5 * 1024 * 1024,
    maxFiles: 6,
  }),
} = {}) {
  const router = Router();
  const controller = createRescueController(rescueService);

  router.get('/nearby', authMiddleware, controller.nearby);
  router.get('/', controller.list);
  router.post('/', authMiddleware, validateBody(createRescueSchema), controller.create);
  router.get('/:id', optionalAuthMiddleware, controller.getById);
  router.post('/:id/assign', authMiddleware, validateBody(assignSchema), controller.assign);
  router.post('/:id/accept', authMiddleware, validateBody(respondSchema), controller.accept);
  router.post('/:id/decline', authMiddleware, validateBody(respondSchema), controller.decline);
  router.post('/:id/images', authMiddleware, multiUploadMiddleware, controller.uploadImages);
  router.patch('/:id/status', authMiddleware, validateBody(updateStatusSchema), controller.updateStatus);

  return router;
}
