import { Router } from 'express';
import { createHealthController } from '../controllers/healthController.js';

export function createHealthRouter(healthService) {
  const router = Router();
  const controller = createHealthController(healthService);

  router.get('/', controller.getHealth);

  return router;
}
