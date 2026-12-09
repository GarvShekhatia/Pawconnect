import { Router } from 'express';
import { z } from 'zod';
import { createLostFoundController } from '../controllers/lostFoundController.js';
import { authenticateJwt, optionalAuth } from '../middleware/auth.js';
import { createMultiImageUploadMiddleware } from '../middleware/upload.js';
import { validateBody } from '../middleware/validate.js';

const createSchema = z.object({
  reportType: z.enum(['LOST', 'FOUND']),
  name: z.string().trim().max(100, 'Name cannot exceed 100 characters').nullable().optional(),
  species: z.enum(['DOG', 'CAT', 'OTHER', 'UNKNOWN']),
  breed: z.string().trim().max(100, 'Breed cannot exceed 100 characters').default('Unknown'),
  color: z.string().trim().min(1, 'Coat color is required').max(60).default('Unknown'),
  gender: z.enum(['MALE', 'FEMALE', 'UNKNOWN']).default('UNKNOWN'),
  ageMonths: z.number().int().min(0).max(360).nullable().optional(),
  eventTimestamp: z
    .string()
    .min(8, 'Event date and time is required')
    .refine((val) => !Number.isNaN(Date.parse(val)), {
      message: 'Please enter a valid date and time',
    })
    .refine((val) => Date.parse(val) <= Date.now() + 60 * 1000, {
      message: 'Last seen / found date and time cannot be in the future',
    }),
  latitude: z
    .number({ invalid_type_error: 'Latitude must be a valid number' })
    .finite('Latitude must be a finite number')
    .min(-90, 'Latitude must be between -90 and 90')
    .max(90, 'Latitude must be between -90 and 90'),
  longitude: z
    .number({ invalid_type_error: 'Longitude must be a valid number' })
    .finite('Longitude must be a finite number')
    .min(-180, 'Longitude must be between -180 and 180')
    .max(180, 'Longitude must be between -180 and 180'),
  areaLabel: z
    .string()
    .trim()
    .min(2, 'Area or neighbourhood label is required (min 2 chars)')
    .max(160),
  distinguishingFeatures: z
    .string()
    .trim()
    .min(10, 'Please describe distinguishing features (min 10 chars)')
    .max(2000),
  additionalObservations: z.string().trim().max(1500).nullable().optional(),
});

const statusSchema = z.object({
  status: z.enum(['ACTIVE', 'POSSIBLE_MATCH', 'REUNITED', 'CLOSED']),
  reunitedWithReportId: z.string().uuid().optional(),
});

export function createLostFoundRouter({
  lostFoundService,
  authMiddleware = authenticateJwt,
  optionalAuthMiddleware = optionalAuth,
  multiUploadMiddleware = createMultiImageUploadMiddleware({
    fieldName: 'images',
    maxBytes: 5 * 1024 * 1024,
    maxFiles: 6,
  }),
} = {}) {
  const router = Router();
  const controller = createLostFoundController(lostFoundService);

  router.get('/', optionalAuthMiddleware, controller.list);
  router.post('/', authMiddleware, validateBody(createSchema), controller.create);
  router.get('/:id', optionalAuthMiddleware, controller.getById);
  router.get('/:id/matches', optionalAuthMiddleware, controller.matches);
  router.post('/:id/images', authMiddleware, multiUploadMiddleware, controller.uploadImages);
  router.patch('/:id/status', authMiddleware, validateBody(statusSchema), controller.updateStatus);

  return router;
}
