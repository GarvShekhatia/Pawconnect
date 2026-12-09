import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { env } from './config/env.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { apiRateLimiter } from './middleware/rateLimiter.js';
import { createAdminRouter } from './routes/adminRoutes.js';
import { createAdoptionRouter } from './routes/adoptionRoutes.js';
import { createAnimalRouter } from './routes/animalRoutes.js';
import { createAuthRouter } from './routes/authRoutes.js';
import { createFosterRouter } from './routes/fosterRoutes.js';
import { createHealthRouter } from './routes/healthRoutes.js';
import { createLostFoundRouter } from './routes/lostFoundRoutes.js';
import { createMediaRouter } from './routes/mediaRoutes.js';
import { createAnimalMedicalRouter, createMedicalRouter } from './routes/medicalRoutes.js';
import { createConversationRouter, createUserSafetyRouter } from './routes/messagingRoutes.js';
import { createNotificationRouter } from './routes/notificationRoutes.js';
import { createOrganizationRouter } from './routes/organizationRoutes.js';
import { createRescueRouter } from './routes/rescueRoutes.js';
import { createUserRouter } from './routes/userRoutes.js';
import { createVolunteerRouter } from './routes/volunteerRoutes.js';

export function createApp(deps = {}) {
  const app = express();
  app.set('trust proxy', 1);

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    })
  );
  app.use(
    cors({
      origin: env.corsAllowedOrigins,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Authorization', 'Content-Type', 'X-Requested-With'],
      credentials: true,
    })
  );
  app.use(express.json({ limit: '1mb' }));
  app.use('/api/v1/media', createMediaRouter(deps.mediaStorage));
  app.use('/api/v1', apiRateLimiter);

  app.use('/api/v1/health', createHealthRouter(deps.healthService));
  app.use(
    '/api/v1/auth',
    createAuthRouter({
      authService: deps.authService,
      authMiddleware: deps.authMiddleware,
      rateLimiter: deps.authRateLimiter,
    })
  );
  app.use(
    '/api/v1/users',
    createUserSafetyRouter({
      messagingService: deps.messagingService,
      authMiddleware: deps.authMiddleware,
    })
  );
  app.use(
    '/api/v1/users',
    createUserRouter({
      userService: deps.userService,
      animalService: deps.animalService,
      authMiddleware: deps.authMiddleware,
      optionalAuthMiddleware: deps.optionalAuthMiddleware,
    })
  );
  app.use(
    '/api/v1/conversations',
    createConversationRouter({
      messagingService: deps.messagingService,
      authMiddleware: deps.authMiddleware,
    })
  );
  app.use(
    '/api/v1/organizations',
    createOrganizationRouter({
      orgService: deps.orgService,
      authMiddleware: deps.authMiddleware,
    })
  );
  app.use(
    '/api/v1/animals',
    createAnimalMedicalRouter({
      medicalService: deps.medicalService,
      authMiddleware: deps.authMiddleware,
    })
  );
  app.use(
    '/api/v1/animals',
    createAnimalRouter({
      animalService: deps.animalService,
      authMiddleware: deps.authMiddleware,
      optionalAuthMiddleware: deps.optionalAuthMiddleware,
    })
  );
  app.use(
    '/api/v1/medical-records',
    createMedicalRouter({
      medicalService: deps.medicalService,
      authMiddleware: deps.authMiddleware,
    })
  );
  app.use(
    '/api/v1/adoptions',
    createAdoptionRouter({
      adoptionService: deps.adoptionService,
      authMiddleware: deps.authMiddleware,
    })
  );
  app.use(
    '/api/v1/rescue',
    createRescueRouter({
      rescueService: deps.rescueService,
      authMiddleware: deps.authMiddleware,
      optionalAuthMiddleware: deps.optionalAuthMiddleware,
    })
  );
  app.use(
    '/api/v1/volunteers',
    createVolunteerRouter({
      volunteerService: deps.volunteerService,
      authMiddleware: deps.authMiddleware,
    })
  );
  app.use(
    '/api/v1/foster',
    createFosterRouter({
      fosterService: deps.fosterService,
      authMiddleware: deps.authMiddleware,
    })
  );
  app.use(
    '/api/v1/lost-found',
    createLostFoundRouter({
      lostFoundService: deps.lostFoundService,
      authMiddleware: deps.authMiddleware,
      optionalAuthMiddleware: deps.optionalAuthMiddleware,
    })
  );
  app.use(
    '/api/v1/notifications',
    createNotificationRouter({
      notificationService: deps.notificationService,
      authMiddleware: deps.authMiddleware,
    })
  );
  app.use(
    '/api/v1/admin',
    createAdminRouter({
      adminService: deps.adminService,
      authMiddleware: deps.authMiddleware,
    })
  );

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
