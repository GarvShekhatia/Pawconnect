import { defaultAuthService } from '../services/authService.js';
import { toPrivateUserDto } from '../services/userService.js';

export function createAuthController(authService = defaultAuthService) {
  return {
    async register(req, res, next) {
      try {
        const result = await authService.register(req.body);
        return res.status(201).json(result);
      } catch (err) {
        return next(err);
      }
    },

    async login(req, res, next) {
      try {
        const result = await authService.login(req.body);
        return res.status(200).json(result);
      } catch (err) {
        return next(err);
      }
    },

    async refresh(req, res, next) {
      try {
        const result = await authService.refresh(req.body);
        return res.status(200).json(result);
      } catch (err) {
        return next(err);
      }
    },

    async logout(req, res, next) {
      try {
        const result = await authService.logout({
          userId: req.user.id,
          jti: req.auth.jti,
          exp: req.auth.exp,
          refreshToken: req.body?.refreshToken,
        });
        return res.status(200).json(result);
      } catch (err) {
        return next(err);
      }
    },

    async verifyEmail(req, res, next) {
      try {
        const result = await authService.verifyEmail(req.body);
        return res.status(200).json(result);
      } catch (err) {
        return next(err);
      }
    },

    async resendVerification(req, res, next) {
      try {
        const result = await authService.resendVerification(req.body);
        return res.status(200).json(result);
      } catch (err) {
        return next(err);
      }
    },

    async me(req, res, next) {
      try {
        return res.status(200).json({ user: toPrivateUserDto(req.user) });
      } catch (err) {
        return next(err);
      }
    },
  };
}
