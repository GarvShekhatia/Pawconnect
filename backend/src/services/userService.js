import { AppError } from '../middleware/errorHandler.js';
import { defaultPreferenceRepository } from '../repositories/preferenceRepository.js';
import { defaultUserRepository } from '../repositories/userRepository.js';
import { uploadImageToStorage, toPublicMediaUrl } from '../utils/storageService.js';
import { defaultAdopterPreferences } from './recommendationScoring.js';

export function toPrivateUserDto(user) {
  return {
    id: user.id,
    fullName: user.full_name,
    email: user.email,
    phone: user.phone,
    profileImageUrl: toPublicMediaUrl(user.profile_image_url),
    city: user.city,
    role: user.role,
    verificationStatus: user.verification_status,
    isEmailVerified: user.is_email_verified,
    isPhoneVerified: user.is_phone_verified,
    accountStatus: user.account_status,
    createdAt: user.created_at,
  };
}

export function toPublicUserDto(user) {
  return {
    id: user.id,
    fullName: user.full_name,
    profileImageUrl: toPublicMediaUrl(user.profile_image_url),
    city: user.city,
    role: user.role,
    verificationStatus: user.verification_status,
    createdAt: user.created_at,
  };
}

export function createUserService({
  userRepo = defaultUserRepository,
  prefRepo = defaultPreferenceRepository,
  uploadAvatar = uploadImageToStorage,
} = {}) {
  return {
    async getPrivateProfile(userId) {
      const user = await userRepo.findById(userId);
      if (!user) {
        throw new AppError(404, 'User not found');
      }
      return toPrivateUserDto(user);
    },

    async getPublicProfile(userId) {
      const user = await userRepo.findById(userId);
      if (!user || user.account_status === 'SUSPENDED') {
        throw new AppError(404, 'User not found');
      }
      return toPublicUserDto(user);
    },

    async updateProfile(userId, payload) {
      const updated = await userRepo.updateProfile(userId, payload);
      if (!updated) {
        throw new AppError(404, 'User not found');
      }
      return toPrivateUserDto(updated);
    },

    async updateAvatar(userId, file, detectedImage) {
      const stored = await uploadAvatar({
        folder: 'avatars',
        ownerId: userId,
        buffer: file.buffer,
        mimeType: detectedImage.mime,
        ext: detectedImage.ext,
      });
      const updated = await userRepo.updateProfileImage(userId, stored.url);
      if (!updated) {
        throw new AppError(404, 'User not found');
      }
      return toPrivateUserDto(updated);
    },

    async getPreferences(userId) {
      const existing = await prefRepo.findByUserId(userId);
      return {
        hasSavedPreferences: Boolean(existing),
        preferences: existing || defaultAdopterPreferences(userId),
      };
    },

    async updatePreferences(userId, payload) {
      if (
        payload.minAgeMonths != null &&
        payload.maxAgeMonths != null &&
        payload.minAgeMonths > payload.maxAgeMonths
      ) {
        throw new AppError(400, 'Minimum age cannot exceed maximum age');
      }
      const saved = await prefRepo.upsertForUser(userId, payload);
      return {
        hasSavedPreferences: true,
        preferences: saved,
      };
    },
  };
}

export const defaultUserService = createUserService();
