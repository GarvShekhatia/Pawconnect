import { Router } from 'express';
import { z } from 'zod';
import { createMedicalController } from '../controllers/medicalController.js';
import { authenticateJwt } from '../middleware/auth.js';
import { createImageUploadMiddleware } from '../middleware/upload.js';
import { validateBody } from '../middleware/validate.js';

const recordTypeEnum = z.enum([
  'VACCINATION',
  'DEWORMING',
  'STERILIZATION',
  'DIAGNOSIS',
  'MEDICATION',
  'VET_VISIT',
  'TREATMENT',
]);

const createSchema = z.object({
  recordType: recordTypeEnum,
  title: z.string().trim().min(2).max(160),
  description: z.string().trim().min(5).max(2500),
  medicationInfo: z.string().trim().max(1000).nullable().optional(),
  vetClinicName: z.string().trim().max(160).nullable().optional(),
  vetName: z.string().trim().max(120).nullable().optional(),
  treatmentDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'treatmentDate must be YYYY-MM-DD'),
  markVetVerified: z.boolean().optional(),
  verificationStatus: z.enum(['USER_ENTERED', 'VET_VERIFIED']).optional(),
});

const updateSchema = createSchema
  .omit({ markVetVerified: true, verificationStatus: true })
  .partial();

const verifySchema = z
  .object({
    vetClinicName: z.string().trim().max(160).optional(),
    vetName: z.string().trim().max(120).optional(),
  })
  .optional();

export function createAnimalMedicalRouter({
  medicalService,
  authMiddleware = authenticateJwt,
} = {}) {
  const router = Router();
  const controller = createMedicalController(medicalService);

  router.get('/:id/medical-records', controller.listForAnimal);
  router.post(
    '/:id/medical-records',
    authMiddleware,
    validateBody(createSchema),
    controller.addForAnimal
  );

  return router;
}

export function createMedicalRouter({
  medicalService,
  authMiddleware = authenticateJwt,
  docUploadMiddleware = createImageUploadMiddleware({
    fieldName: 'document',
    maxBytes: 5 * 1024 * 1024,
  }),
} = {}) {
  const router = Router();
  const controller = createMedicalController(medicalService);

  router.use(authMiddleware);

  router.put('/:id', validateBody(updateSchema), controller.update);
  router.patch('/:id/verify', validateBody(verifySchema), controller.verify);
  router.post('/:id/document', docUploadMiddleware, controller.uploadDocument);

  return router;
}
