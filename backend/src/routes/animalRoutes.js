import { Router } from 'express';
import { z } from 'zod';
import { createAnimalController } from '../controllers/animalController.js';
import { authenticateJwt, optionalAuth } from '../middleware/auth.js';
import {
  createImageUploadMiddleware,
  createMultiImageUploadMiddleware,
} from '../middleware/upload.js';
import { validateBody } from '../middleware/validate.js';

const triStateEnum = z.enum(['YES', 'NO', 'UNKNOWN']);
const speciesEnum = z.enum(['DOG', 'CAT', 'OTHER', 'UNKNOWN']);
const genderEnum = z.enum(['MALE', 'FEMALE', 'UNKNOWN']);
const sizeEnum = z.enum(['SMALL', 'MEDIUM', 'LARGE', 'UNKNOWN']);
const activityEnum = z.enum(['LOW', 'MODERATE', 'HIGH', 'UNKNOWN']);
const listingTypeEnum = z.enum(['ADOPTION', 'RESCUE', 'FOSTER', 'LOST', 'FOUND']);
const statusEnum = z.enum([
  'AVAILABLE',
  'PENDING',
  'ADOPTED',
  'FOSTERED',
  'RESCUED',
  'REUNITED',
  'CLOSED',
  'ARCHIVED',
]);

const createAnimalSchema = z.object({
  name: z.string().trim().max(100).nullable().optional(),
  species: speciesEnum,
  breed: z.string().trim().max(100).default('Unknown'),
  ageMonths: z.number().int().min(0).max(360).nullable().optional(),
  gender: genderEnum.default('UNKNOWN'),
  size: sizeEnum.default('UNKNOWN'),
  color: z.string().trim().max(60).default('Unknown'),
  description: z.string().trim().min(10, 'Description must be at least 10 characters').max(3000),
  healthStatus: z.string().trim().max(80).default('Unknown'),
  vaccinated: triStateEnum.default('UNKNOWN'),
  dewormed: triStateEnum.default('UNKNOWN'),
  sterilized: triStateEnum.default('UNKNOWN'),
  temperament: z.array(z.string().trim().min(1).max(40)).max(12).default([]),
  activityLevel: activityEnum.default('UNKNOWN'),
  goodWithDogs: triStateEnum.default('UNKNOWN'),
  goodWithCats: triStateEnum.default('UNKNOWN'),
  goodWithKids: triStateEnum.default('UNKNOWN'),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  areaLabel: z.string().trim().min(2, 'Area or city label is required').max(160),
  listingType: listingTypeEnum,
});

const updateAnimalSchema = createAnimalSchema.partial();

const statusUpdateSchema = z.object({
  status: statusEnum,
});

const reportSchema = z.object({
  reason: z.string().trim().min(3).max(80),
  description: z.string().trim().max(1000).optional(),
});

export function createAnimalRouter({
  animalService,
  authMiddleware = authenticateJwt,
  optionalAuthMiddleware = optionalAuth,
  multiUploadMiddleware = createMultiImageUploadMiddleware({
    fieldName: 'images',
    maxBytes: 5 * 1024 * 1024,
    maxFiles: 6,
  }),
  singleAiUploadMiddleware = createImageUploadMiddleware({
    fieldName: 'image',
    maxBytes: 5 * 1024 * 1024,
  }),
  optionalImageUploadMiddleware = createImageUploadMiddleware({
    fieldName: 'image',
    maxBytes: 5 * 1024 * 1024,
    optional: true,
  }),
} = {}) {
  const router = Router();
  const controller = createAnimalController(animalService);

  router.get('/nearby', optionalAuthMiddleware, controller.nearby);
  router.get('/recommendations', authMiddleware, controller.recommendations);
  router.get('/', optionalAuthMiddleware, controller.list);
  router.post(
    '/ai/analyze-image',
    authMiddleware,
    singleAiUploadMiddleware,
    controller.analyzeImage
  );
  router.post(
    '/check-duplicates',
    authMiddleware,
    optionalImageUploadMiddleware,
    controller.checkDuplicates
  );
  router.post('/', authMiddleware, validateBody(createAnimalSchema), controller.create);
  router.get('/:id', optionalAuthMiddleware, controller.getById);
  router.put('/:id', authMiddleware, validateBody(updateAnimalSchema), controller.update);
  router.delete('/:id', authMiddleware, controller.archive);
  router.patch('/:id/status', authMiddleware, validateBody(statusUpdateSchema), controller.updateStatus);

  router.post('/:id/images', authMiddleware, multiUploadMiddleware, controller.uploadImages);
  router.delete('/:id/images/:imageId', authMiddleware, controller.deleteImage);
  router.patch('/:id/images/:imageId/primary', authMiddleware, controller.setPrimaryImage);

  router.post('/:id/report', authMiddleware, validateBody(reportSchema), controller.report);

  return router;
}
