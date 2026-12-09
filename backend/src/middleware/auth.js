import { AppError } from './errorHandler.js';
import { defaultTokenRepository } from '../repositories/tokenRepository.js';
import { defaultUserRepository } from '../repositories/userRepository.js';
import { verifyAccessToken } from '../utils/jwt.js';

export function createAuthMiddleware({
  userRepo = defaultUserRepository,
  tokenRepo = defaultTokenRepository,
} = {}) {
  async function resolveUserFromToken(rawToken) {
    if (!rawToken) {
      throw new AppError(401, 'Authentication required');
    }

    let decoded;
    try {
      decoded = verifyAccessToken(rawToken);
    } catch (err) {
      if (err.name === 'TokenExpiredError') {
        throw new AppError(401, 'Access token expired');
      }
      throw new AppError(401, 'Invalid access token');
    }

    if (!decoded.sub || !decoded.jti) {
      throw new AppError(401, 'Invalid access token payload');
    }

    const revoked = await tokenRepo.isAccessTokenRevoked(decoded.jti);
    if (revoked) {
      throw new AppError(401, 'Token has been revoked');
    }

    const user = await userRepo.findById(decoded.sub);
    if (!user) {
      throw new AppError(401, 'User account not found');
    }

    if (user.account_status === 'SUSPENDED') {
      throw new AppError(403, 'Account is suspended');
    }

    if (user.token_version !== decoded.tokenVersion) {
      throw new AppError(401, 'Session is no longer valid');
    }

    return {
      user,
      auth: { jti: decoded.jti, exp: decoded.exp },
    };
  }

  async function resolveUserFromHeader(req) {
    const authHeader = req.headers.authorization || '';
    if (!authHeader.startsWith('Bearer ')) {
      throw new AppError(401, 'Authentication required');
    }
    return resolveUserFromToken(authHeader.slice(7).trim());
  }

  async function authenticateJwt(req, _res, next) {
    try {
      const { user, auth } = await resolveUserFromHeader(req);
      req.user = user;
      req.auth = auth;
      return next();
    } catch (err) {
      return next(err);
    }
  }

  async function optionalAuth(req, _res, next) {
    const authHeader = req.headers.authorization || '';
    if (!authHeader.startsWith('Bearer ')) {
      req.user = null;
      return next();
    }
    try {
      const { user, auth } = await resolveUserFromHeader(req);
      req.user = user;
      req.auth = auth;
    } catch {
      req.user = null;
    }
    return next();
  }

  function requireRole(...allowedRoles) {
    return (req, _res, next) => {
      if (!req.user) {
        return next(new AppError(401, 'Authentication required'));
      }
      if (!allowedRoles.includes(req.user.role)) {
        return next(new AppError(403, 'Insufficient permissions for this action'));
      }
      return next();
    };
  }

  return { authenticateJwt, optionalAuth, requireRole, resolveUserFromToken };
}

export const { authenticateJwt, optionalAuth, requireRole, resolveUserFromToken } =
  createAuthMiddleware();
