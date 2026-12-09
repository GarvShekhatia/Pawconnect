import { Router } from 'express';
import { z } from 'zod';
import { createAuthController } from '../controllers/authController.js';
import { authenticateJwt } from '../middleware/auth.js';
import { authRateLimiter } from '../middleware/rateLimiter.js';
import { validateBody } from '../middleware/validate.js';

const registerSchema = z.object({
  fullName: z.string().trim().min(2, 'Full name must be at least 2 characters').max(120),
  email: z.string().trim().email('Valid email is required').max(255),
  password: z.string().min(8, 'Password must be at least 8 characters').max(128),
  city: z.string().trim().max(100).optional(),
  phone: z.string().trim().max(20).optional(),
  role: z.string().trim().toUpperCase().optional(),
});

const loginSchema = z.object({
  email: z.string().trim().email('Valid email is required'),
  password: z.string().min(1, 'Password is required'),
});

const refreshSchema = z.object({
  refreshToken: z.string().min(10, 'Refresh token is required'),
});

const verifyEmailSchema = z.object({
  token: z.string().min(10, 'Verification token is required'),
});

const resendSchema = z.object({
  email: z.string().trim().email('Valid email is required'),
});

const logoutSchema = z.object({
  refreshToken: z.string().optional(),
}).optional();

export function createAuthRouter({
  authService,
  authMiddleware = authenticateJwt,
  rateLimiter = authRateLimiter,
} = {}) {
  const router = Router();
  const controller = createAuthController(authService);

  router.post('/register', rateLimiter, validateBody(registerSchema), controller.register);
  router.post('/login', rateLimiter, validateBody(loginSchema), controller.login);
  router.post('/refresh', rateLimiter, validateBody(refreshSchema), controller.refresh);
  router.post('/verify-email', rateLimiter, validateBody(verifyEmailSchema), controller.verifyEmail);
  router.post('/resend-verification', rateLimiter, validateBody(resendSchema), controller.resendVerification);
  router.post('/logout', authMiddleware, validateBody(logoutSchema), controller.logout);
  router.get('/me', authMiddleware, controller.me);

  return router;
}
