import { Router } from 'express';
import { z } from 'zod';
import { createVolunteerController } from '../controllers/volunteerController.js';
import { authenticateJwt } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';

const applySchema = z.object({
  bio: z.string().trim().min(10, 'Tell us a bit about your motivation (min 10 chars)').max(1500),
  experience: z.string().trim().min(5, 'Describe your animal handling experience').max(1500),
  hasTransport: z.boolean().default(false),
  serviceRadiusKm: z.coerce.number().int().min(1).max(50).default(10),
  latitude: z.coerce.number().min(-90).max(90).optional(),
  longitude: z.coerce.number().min(-180).max(180).optional(),
});

const availabilitySchema = z.object({
  isAvailable: z.boolean().optional(),
  serviceRadiusKm: z.coerce.number().int().min(1).max(50).optional(),
  latitude: z.coerce.number().min(-90).max(90).optional(),
  longitude: z.coerce.number().min(-180).max(180).optional(),
});

export function createVolunteerRouter({
  volunteerService,
  authMiddleware = authenticateJwt,
} = {}) {
  const router = Router();
  const controller = createVolunteerController(volunteerService);

  router.use(authMiddleware);

  router.post('/apply', validateBody(applySchema), controller.apply);
  router.get('/me', controller.me);
  router.patch('/me/availability', validateBody(availabilitySchema), controller.updateAvailability);
  router.get('/verified', controller.listVerified);

  return router;
}
