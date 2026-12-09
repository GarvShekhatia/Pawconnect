import { Router } from 'express';
import { z } from 'zod';
import { createFosterController } from '../controllers/fosterController.js';
import { authenticateJwt } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';

const dateRegex = /^\d{4}-\d{2}-\d{2}$/;

const profileSchema = z.object({
  preferredSpecies: z.enum(['DOG', 'CAT', 'BOTH']),
  availableFrom: z.string().regex(dateRegex, 'availableFrom must be YYYY-MM-DD'),
  availableUntil: z
    .union([z.string().regex(dateRegex, 'availableUntil must be YYYY-MM-DD'), z.null()])
    .optional(),
  availableSpace: z.string().trim().min(2).max(120),
  capacity: z.coerce.number().int().min(1).max(20).default(1),
  latitude: z.coerce.number().min(-90).max(90),
  longitude: z.coerce.number().min(-180).max(180),
  areaLabel: z.string().trim().min(2).max(160),
  experience: z.string().trim().max(1500).optional(),
  additionalInfo: z.string().trim().max(1500).optional(),
  status: z.enum(['AVAILABLE', 'PAUSED']).default('AVAILABLE'),
});

const requestSchema = z.object({
  animalId: z.string().uuid('Valid animalId is required'),
  fosterUserId: z.string().uuid('Valid fosterUserId is required').optional(),
  startDate: z.string().regex(dateRegex, 'startDate must be YYYY-MM-DD'),
  endDate: z
    .union([z.string().regex(dateRegex, 'endDate must be YYYY-MM-DD'), z.null()])
    .optional(),
  notes: z.string().trim().max(1500).optional(),
});

const statusSchema = z.object({
  status: z.enum(['APPROVED', 'ACTIVE', 'COMPLETED', 'CANCELLED']),
  notes: z.string().trim().max(1500).optional(),
});

export function createFosterRouter({
  fosterService,
  authMiddleware = authenticateJwt,
} = {}) {
  const router = Router();
  const controller = createFosterController(fosterService);

  router.use(authMiddleware);

  router.post('/profile', validateBody(profileSchema), controller.upsertProfile);
  router.get('/profile/me', controller.getMyProfile);
  router.get('/available', controller.listAvailable);
  router.post('/requests', validateBody(requestSchema), controller.createRequest);
  router.get('/requests/my', controller.myRequests);
  router.patch('/requests/:id/status', validateBody(statusSchema), controller.updateStatus);

  return router;
}
