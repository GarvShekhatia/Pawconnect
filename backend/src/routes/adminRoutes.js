import { Router } from 'express';
import { z } from 'zod';
import { createAdminController } from '../controllers/adminController.js';
import { authenticateJwt, requireRole } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';

const suspendSchema = z.object({
  reason: z.string().trim().min(3, 'Suspension reason is required').max(500),
});

const resolveReportSchema = z.object({
  status: z.enum(['UNDER_REVIEW', 'ACTION_TAKEN', 'DISMISSED']),
  resolutionNotes: z.string().trim().max(1000).optional(),
});

const removeListingSchema = z
  .object({
    reason: z.string().trim().max(500).optional(),
  })
  .optional();

const verifyVolunteerSchema = z.object({
  verificationStatus: z.enum(['VERIFIED', 'REJECTED', 'SUSPENDED']),
  note: z.string().trim().max(500).optional(),
});

const verifyOrganizationSchema = z.object({
  verificationStatus: z.enum(['VERIFIED', 'REJECTED', 'SUSPENDED']),
  note: z.string().trim().max(500).optional(),
});

export function createAdminRouter({
  adminService,
  authMiddleware = authenticateJwt,
} = {}) {
  const router = Router();
  const controller = createAdminController(adminService);

  router.use(authMiddleware, requireRole('ADMIN'));

  router.get('/dashboard', controller.dashboard);
  router.get('/analytics', controller.analytics);
  router.get('/users', controller.listUsers);
  router.patch('/users/:id/suspend', validateBody(suspendSchema), controller.suspendUser);
  router.patch('/users/:id/unsuspend', controller.unsuspendUser);
  router.get('/reports', controller.listReports);
  router.patch('/reports/:id', validateBody(resolveReportSchema), controller.resolveReport);
  router.delete('/listings/:id', validateBody(removeListingSchema), controller.removeListing);
  router.get('/volunteers', controller.listVolunteerApplications);
  router.patch(
    '/volunteers/:userId/verify',
    validateBody(verifyVolunteerSchema),
    controller.verifyVolunteer
  );
  router.patch(
    '/organizations/:id/verify',
    validateBody(verifyOrganizationSchema),
    controller.verifyOrganization
  );
  router.get('/audit-logs', controller.listAuditLogs);

  return router;
}
