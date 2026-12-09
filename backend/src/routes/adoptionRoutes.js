import { Router } from 'express';
import { z } from 'zod';
import { createAdoptionController } from '../controllers/adoptionController.js';
import { authenticateJwt } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';

const submitSchema = z.object({
  animalId: z.string().uuid('Valid animalId is required'),
  reason: z.string().trim().min(10, 'Please explain why you want to adopt').max(2000),
  petExperience: z.string().trim().min(2, 'Please describe your pet experience').max(1500),
  housingType: z.string().trim().min(2).max(50),
  hasPetPermission: z.boolean(),
  primaryCaregiver: z.string().trim().min(2).max(120),
  hasOtherPets: z.boolean(),
  otherPetsDetails: z.string().trim().max(500).nullable().optional(),
  dailyTimeCommitment: z.string().trim().min(2).max(120),
  financiallyPrepared: z.boolean(),
  willingVetCare: z.boolean(),
});

const statusSchema = z.object({
  status: z.enum([
    'PENDING',
    'UNDER_REVIEW',
    'SHORTLISTED',
    'ACCEPTED',
    'REJECTED',
    'WITHDRAWN',
    'COMPLETED',
  ]),
  reviewerNotes: z.string().trim().max(1000).optional(),
});

export function createAdoptionRouter({
  adoptionService,
  authMiddleware = authenticateJwt,
} = {}) {
  const router = Router();
  const controller = createAdoptionController(adoptionService);

  router.use(authMiddleware);

  router.post('/', validateBody(submitSchema), controller.submit);
  router.get('/my-applications', controller.myApplications);
  router.get('/received', controller.received);
  router.get('/:id', controller.getById);
  router.patch('/:id/status', validateBody(statusSchema), controller.updateStatus);

  return router;
}
