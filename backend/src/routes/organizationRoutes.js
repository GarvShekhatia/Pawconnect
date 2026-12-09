import { Router } from 'express';
import { z } from 'zod';
import { createOrganizationController } from '../controllers/organizationController.js';
import { authenticateJwt } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';

const createOrgSchema = z.object({
  name: z.string().trim().min(2).max(160),
  description: z.string().trim().max(2000).optional(),
  contactEmail: z.string().trim().email().max(255),
  phone: z.string().trim().max(20).optional(),
  website: z.string().trim().max(255).optional(),
  registrationNumber: z.string().trim().max(100).optional(),
  verificationDocUrl: z.string().trim().max(500).optional(),
  city: z.string().trim().min(2).max(100),
  areaLabel: z.string().trim().max(160).optional(),
});

const updateOrgSchema = createOrgSchema.partial();

const addMemberSchema = z.object({
  userId: z.string().uuid('Valid userId is required'),
  memberRole: z.enum(['OWNER', 'ADMIN', 'STAFF', 'VOLUNTEER']).default('STAFF'),
});

const updateMemberSchema = z.object({
  memberRole: z.enum(['OWNER', 'ADMIN', 'STAFF', 'VOLUNTEER']).optional(),
  status: z.enum(['ACTIVE', 'REMOVED']).optional(),
});

export function createOrganizationRouter({
  orgService,
  authMiddleware = authenticateJwt,
} = {}) {
  const router = Router();
  const controller = createOrganizationController(orgService);

  router.get('/', controller.list);
  router.get('/:id', controller.getById);

  router.post('/', authMiddleware, validateBody(createOrgSchema), controller.create);
  router.put('/:id', authMiddleware, validateBody(updateOrgSchema), controller.update);
  router.get('/:id/members', authMiddleware, controller.listMembers);
  router.post('/:id/members', authMiddleware, validateBody(addMemberSchema), controller.addMember);
  router.patch(
    '/:id/members/:userId',
    authMiddleware,
    validateBody(updateMemberSchema),
    controller.updateMember
  );

  return router;
}
