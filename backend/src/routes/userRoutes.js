import { Router } from 'express';
import { z } from 'zod';
import { createUserController } from '../controllers/userController.js';
import { authenticateJwt, optionalAuth } from '../middleware/auth.js';
import { createImageUploadMiddleware } from '../middleware/upload.js';
import { validateBody } from '../middleware/validate.js';

const updateProfileSchema = z
  .object({
    fullName: z.string().trim().min(2).max(120).optional(),
    city: z.string().trim().max(100).optional(),
    phone: z.string().trim().max(20).optional(),
  })
  .strict();

const updatePreferencesSchema = z
  .object({
    preferredSpecies: z.enum(['DOG', 'CAT', 'ANY']).default('ANY'),
    preferredSize: z.enum(['SMALL', 'MEDIUM', 'LARGE', 'ANY']).default('ANY'),
    minAgeMonths: z.number().int().min(0).max(360).nullable().optional(),
    maxAgeMonths: z.number().int().min(0).max(360).nullable().optional(),
    livingEnvironment: z.enum(['APARTMENT', 'HOUSE_WITH_YARD', 'FARM', 'ANY']).default('ANY'),
    activityLevel: z.enum(['LOW', 'MODERATE', 'HIGH', 'ANY']).default('MODERATE'),
    hasOtherPets: z.boolean().default(false),
    hasDogs: z.boolean().default(false),
    hasCats: z.boolean().default(false),
    hasChildren: z.boolean().default(false),
    petExperience: z.enum(['FIRST_TIME', 'EXPERIENCED', 'ANY']).default('FIRST_TIME'),
    preferredDistanceKm: z.number().int().min(1).max(500).default(25),
    areaLabel: z.string().trim().max(160).nullable().optional(),
    latitude: z.number().min(-90).max(90).nullable().optional(),
    longitude: z.number().min(-180).max(180).nullable().optional(),
  })
  .strict();

export function createUserRouter({
  userService,
  animalService,
  authMiddleware = authenticateJwt,
  optionalAuthMiddleware = optionalAuth,
  avatarUploadMiddleware = createImageUploadMiddleware({ fieldName: 'avatar', maxBytes: 2 * 1024 * 1024 }),
} = {}) {
  const router = Router();
  const controller = createUserController(userService, animalService);

  router.get('/me', authMiddleware, controller.getMe);
  router.put('/me', authMiddleware, validateBody(updateProfileSchema), controller.updateMe);
  router.post('/me/avatar', authMiddleware, avatarUploadMiddleware, controller.uploadAvatar);

  router.get('/me/preferences', authMiddleware, controller.getPreferences);
  router.put(
    '/me/preferences',
    authMiddleware,
    validateBody(updatePreferencesSchema),
    controller.updatePreferences
  );

  router.get('/me/saved-animals', authMiddleware, controller.getSavedAnimals);
  router.post('/me/saved-animals/:animalId', authMiddleware, controller.saveAnimal);
  router.delete('/me/saved-animals/:animalId', authMiddleware, controller.unsaveAnimal);

  router.get('/:id/listings', optionalAuthMiddleware, controller.getUserListings);
  router.get('/:id', controller.getPublicById);

  return router;
}
