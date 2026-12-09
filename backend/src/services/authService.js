import bcrypt from 'bcrypt';
import { withTransaction } from '../config/db.js';
import { env } from '../config/env.js';
import { AppError } from '../middleware/errorHandler.js';
import { defaultTokenRepository } from '../repositories/tokenRepository.js';
import { defaultUserRepository } from '../repositories/userRepository.js';
import { generateOpaqueToken, hashToken, signAccessToken } from '../utils/jwt.js';
import { defaultMailService } from './mailService.js';
import { toPrivateUserDto } from './userService.js';

const BCRYPT_ROUNDS = 12;
const PUBLIC_REGISTER_ROLES = new Set(['USER', 'VOLUNTEER', 'ORGANIZATION']);

export function createAuthService({
  userRepo = defaultUserRepository,
  tokenRepo = defaultTokenRepository,
  mailService = defaultMailService,
  runTransaction = withTransaction,
} = {}) {
  async function issueSessionTokens(user) {
    const { token: accessToken } = signAccessToken(user);
    const refreshToken = generateOpaqueToken();
    const refreshExpiresAt = new Date(
      Date.now() + env.jwt.refreshExpiresInDays * 24 * 60 * 60 * 1000
    );

    await tokenRepo.createRefreshToken({
      userId: user.id,
      tokenHash: hashToken(refreshToken),
      expiresAt: refreshExpiresAt,
    });

    return { accessToken, refreshToken };
  }

  async function sendVerificationForUser(user) {
    const rawToken = generateOpaqueToken();
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
    await tokenRepo.createEmailVerificationToken({
      userId: user.id,
      tokenHash: hashToken(rawToken),
      expiresAt,
    });

    try {
      await mailService.sendVerificationEmail({
        to: user.email,
        fullName: user.full_name,
        token: rawToken,
      });
    } catch (err) {
      // Do not block registration if dev mail server is temporarily down.
      if (env.nodeEnv !== 'test') {
        console.warn('Failed to send verification email:', err.message);
      }
    }
  }

  return {
    async register({ fullName, email, password, city, phone, role = 'USER' }) {
      if (role === 'ADMIN' || !PUBLIC_REGISTER_ROLES.has(role)) {
        throw new AppError(403, 'Public registration cannot assign administrative roles');
      }

      const existing = await userRepo.findByEmail(email);
      if (existing) {
        throw new AppError(409, 'An account with this email already exists');
      }

      const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
      const verificationStatus = role === 'USER' ? 'UNVERIFIED' : 'PENDING';

      const user = await userRepo.create({
        fullName,
        email,
        passwordHash,
        city,
        phone,
        role,
        verificationStatus,
      });

      await sendVerificationForUser(user);
      const tokens = await issueSessionTokens(user);

      return {
        user: toPrivateUserDto(user),
        ...tokens,
      };
    },

    async login({ email, password }) {
      const user = await userRepo.findByEmail(email);
      if (!user) {
        throw new AppError(401, 'Invalid email or password');
      }

      const matches = await bcrypt.compare(password, user.password_hash);
      if (!matches) {
        throw new AppError(401, 'Invalid email or password');
      }

      if (user.account_status === 'SUSPENDED') {
        throw new AppError(403, 'Your account has been suspended');
      }

      const tokens = await issueSessionTokens(user);
      return {
        user: toPrivateUserDto(user),
        ...tokens,
      };
    },

    async refresh({ refreshToken }) {
      const tokenHash = hashToken(refreshToken);
      const record = await tokenRepo.findValidRefreshToken(tokenHash);
      if (!record) {
        throw new AppError(401, 'Invalid or expired refresh token');
      }

      const user = await userRepo.findById(record.user_id);
      if (!user) {
        throw new AppError(401, 'User account not found');
      }
      if (user.account_status === 'SUSPENDED') {
        throw new AppError(403, 'Your account has been suspended');
      }

      await tokenRepo.revokeRefreshTokenByHash(tokenHash);
      const tokens = await issueSessionTokens(user);

      return {
        user: toPrivateUserDto(user),
        ...tokens,
      };
    },

    async logout({ userId, jti, exp, refreshToken }) {
      const expiresAt = exp ? new Date(exp * 1000) : new Date(Date.now() + 15 * 60 * 1000);
      await tokenRepo.revokeAccessToken({ jti, userId, expiresAt });
      if (refreshToken) {
        await tokenRepo.revokeRefreshTokenByHash(hashToken(refreshToken));
      }
      return { message: 'Logged out successfully' };
    },

    async verifyEmail({ token }) {
      const tokenHash = hashToken(token);
      return runTransaction(async (client) => {
        const record = await tokenRepo.findValidEmailVerificationToken(tokenHash, client);
        if (!record) {
          throw new AppError(400, 'Verification token is invalid or expired');
        }
        await tokenRepo.consumeEmailVerificationToken(record.id, client);
        const updatedUser = await userRepo.markEmailVerified(record.user_id, client);
        return {
          message: 'Email verified successfully',
          user: toPrivateUserDto(updatedUser),
        };
      });
    },

    async resendVerification({ email }) {
      const user = await userRepo.findByEmail(email);
      if (user && !user.is_email_verified && user.account_status === 'ACTIVE') {
        await sendVerificationForUser(user);
      }
      return {
        message: 'If an unverified account exists for that email, a verification link has been sent.',
      };
    },
  };
}

export const defaultAuthService = createAuthService();
